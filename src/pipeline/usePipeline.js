import { useEffect, useRef, useState } from 'react'
import { createPipelineApi, DEFAULT_SIMULATION } from './api.js'
import { createDeals, mergeDeals } from './deals.js'

export function usePipeline() {
  const [deals, setDeals] = useState(createDeals)
  const [api] = useState(() => createPipelineApi(deals))
  const [settings, setSettings] = useState(DEFAULT_SIMULATION)
  const [updates, setUpdates] = useState(new Map())
  const [pending, setPending] = useState(new Map())
  const [report, setReport] = useState(null)
  const [progress, setProgress] = useState(null)
  const [undo, setUndo] = useState([])
  const running = useRef(false)

  useEffect(() => api.subscribe((deal) => {
    setUpdates((queued) => new Map(queued).set(deal.id, deal))
  }), [api])

  useEffect(() => {
    if (settings.updateInterval === 0) return
    const timer = setInterval(() => api.teammateChange(), settings.updateInterval * 1000)
    return () => clearInterval(timer)
  }, [api, settings.updateInterval])

  function configure(next) {
    api.configure(next)
    setSettings(next)
  }

  function applyUpdates() {
    setDeals((listed) => mergeDeals(listed, [...updates.values()]))
    setUpdates(new Map())
  }

  async function run(changes, kind, priorIssues = []) {
    if (running.current || !changes.length) return
    running.current = true
    if (kind === 'move') setUndo([])
    setPending(new Map(changes.map((change) => [change.id, change.stage])))
    setReport(null)
    setProgress({ checked: 0, total: changes.length, kind })
    try {
      const results = await api.save(changes, (checked) => {
        setProgress({ checked, total: changes.length, kind })
      })
      const applied = results.filter((result) => result.status === 'saved')
      const issues = results.filter(({ status }) => status !== 'saved' && status !== 'unchanged')
      const known = results.flatMap(({ deal }) => deal ? [deal] : [])
      setDeals((listed) => mergeDeals(listed, known))
      setUpdates((queued) => {
        const next = new Map(queued)
        for (const deal of known) {
          if (next.get(deal.id)?.revision <= deal.revision) next.delete(deal.id)
        }
        return next
      })
      const undoEntries = applied.map(({ deal, previousStage }) => ({
        id: deal.id, stage: previousStage, expectedRevision: deal.revision,
      }))
      if (kind === 'move' && undoEntries.length) setUndo(undoEntries)
      if (kind === 'retry move') setUndo((previous) => [...previous, ...undoEntries])
      if (kind === 'undo' || kind === 'retry undo') setUndo([])
      setReport({
        kind,
        saved: applied.length,
        unchanged: results.length - applied.length - issues.length,
        issues: [...priorIssues, ...issues],
      })
    } catch {
      setReport({
        kind, saved: 0, unchanged: 0,
        issues: [...priorIssues, ...changes.map((change) => ({ change, status: 'unknown' }))],
      })
    } finally {
      running.current = false
      setProgress(null)
      setPending(new Map())
    }
  }

  const retryable = report?.issues.filter(({ status }) => status === 'failed' || status === 'offline') ?? []

  function retry(id) {
    if (!retryable.length) return
    const chosen = id === undefined ? retryable : retryable.filter(({ change }) => change.id === id)
    const chosenIds = new Set(chosen.map(({ change }) => change.id))
    const remaining = report.issues.filter(({ change }) => !chosenIds.has(change.id))
    const kind = report.kind.endsWith('undo') ? 'retry undo' : 'retry move'
    return run(chosen.map(({ change }) => change), kind, remaining)
  }

  return {
    deals, settings, configure, updates, applyUpdates, pending, progress, report, undo,
    retry, retryable, run,
    simulate: (id) => api.teammateChange(id),
  }
}
