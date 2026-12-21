import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { DealTable } from './components/DealTable.jsx'
import { MoveDialog } from './components/MoveDialog.jsx'
import { Simulator } from './components/Simulator.jsx'
import { CURRENT_OWNER, PAGE_SIZE, OWNERS, STAGES, number, queryDeals, summarize } from './pipeline/deals.js'
import { usePipeline } from './pipeline/usePipeline.js'

const shortcuts = [
  ['Move row focus', '↑ / ↓', 'J / K'],
  ['Select or unselect', 'Space'],
  ['Extend selection', 'Shift + J / K'],
  ['Select all matching', 'Ctrl / ⌘ + A'],
  ['Move selected deals', 'M'],
  ['Undo last move', 'Ctrl / ⌘ + Z'],
  ['Retry failed saves', 'R'],
  ['Apply teammate updates', 'U'],
  ['Search', '/'],
  ['Clear selection', 'Esc'],
]

export default function App() {
  const pipeline = usePipeline()
  const { deals, report, pending, updates, progress, retryable, undo } = pipeline
  const [view, setView] = useState('all')
  const [stage, setStage] = useState('')
  const [owner, setOwner] = useState('')
  const [order, setOrder] = useState('default')
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [requestedPage, setPage] = useState(0)
  const [selected, setSelected] = useState(new Set())
  const [intent, setIntent] = useState(null)
  const searchInput = useRef(null)
  const scrollRef = useRef(null)
  const focusIndex = useRef(0)
  const busy = Boolean(progress)
  const searching = search !== deferredSearch

  const summary = useMemo(() => summarize(deals), [deals])
  const matching = useMemo(() => queryDeals(deals, {
    search: deferredSearch, view, stage, owner, order,
  }), [deals, deferredSearch, view, stage, owner, order])
  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE))
  const page = Math.min(requestedPage, pages - 1)
  const first = page * PAGE_SIZE
  const rows = matching.slice(first, first + PAGE_SIZE)
  const issues = useMemo(() => new Map(report?.issues.map(({ change, status }) => [change.id, status])), [report])
  const conflicts = report?.issues.filter(({ status }) => status === 'conflict').length ?? 0
  const selectedCount = selected.size

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
    focusIndex.current = 0
  }, [page, view, stage, owner, order, deferredSearch])

  function filter(setter, value) {
    setter(value)
    setPage(0)
    setSelected(new Set())
  }

  function select(id, checked) {
    setSelected((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function selectPage(checked) {
    setSelected((current) => {
      const next = new Set(current)
      for (const row of rows) {
        if (checked) next.add(row.id)
        else next.delete(row.id)
      }
      return next
    })
  }

  function selectMatching() {
    if (!searching) setSelected(new Set(matching.map(({ id }) => id)))
  }

  function applyUpdates() {
    if (busy) return
    pipeline.applyUpdates()
    setSelected(new Set())
  }

  function startMove(ids, destination) {
    if (!busy && !searching && ids.length) setIntent({
      deals: ids.map((id) => deals[id]),
      stage: destination,
    })
  }

  function confirmMove(changes) {
    setIntent(null)
    setSelected(new Set())
    void pipeline.run(changes, 'move')
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) {
        searchInput.current?.focus({ preventScroll: true })
      }
    })
  }

  function undoMove() {
    if (!busy && undo.length) void pipeline.run(undo, 'undo')
  }

  function focusRow(index) {
    scrollRef.current?.querySelector(`[data-row-checkbox="${index}"]`)?.focus()
  }

  function navigateRow(event, index) {
    const direction = { arrowdown: 1, arrowup: -1, j: 1, k: -1 }[event.key.toLowerCase()]
    if (!direction || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    const next = Math.max(0, Math.min(rows.length - 1, index + direction))
    if (event.shiftKey) {
      setSelected((current) => new Set([...current, rows[index].id, rows[next].id]))
    }
    focusRow(next)
  }

  function handleKeys(event) {
    if (intent || event.defaultPrevented || !(event.target instanceof HTMLElement)) return
    const { key, target, ctrlKey, metaKey, altKey } = event
    const command = ctrlKey || metaKey
    const editable = target.matches('textarea, select, [contenteditable], input:not([type="checkbox"])')
    if (key === 'Escape' && selectedCount) {
      event.preventDefault()
      setSelected(new Set())
      return
    }
    if (editable || altKey) return
    if (command && key.toLowerCase() === 'a' && scrollRef.current?.contains(target)) {
      event.preventDefault()
      selectMatching()
    } else if (command && key.toLowerCase() === 'z' && undo.length && !busy) {
      event.preventDefault()
      undoMove()
    } else if (!command && key === '/') {
      event.preventDefault()
      searchInput.current?.focus()
    } else if (!command && key === 'm') {
      const current = rows[focusIndex.current]
      startMove(selectedCount ? [...selected] : current ? [current.id] : [])
    } else if (!command && key === 'r' && !busy) {
      void pipeline.retry()
    } else if (!command && key === 'u' && updates.size) {
      applyUpdates()
    }
  }

  useEffect(() => {
    document.addEventListener('keydown', handleKeys)
    return () => document.removeEventListener('keydown', handleKeys)
  })

  const views = [
    ['all', 'All deals'],
    ['due', `Today’s focus · ${number.format(summary.due)}`],
    ['mine', 'My deals'],
    ['stale', 'Stale > 14 days'],
    ['closing', 'Closing this week'],
  ]
  const simTarget = deals[selected.values().next().value] ?? rows[0]

  return (
    <main className="workspace">
      <header className="topbar">
        <div className="heading">
          <h1>Pipeline</h1>
          <span>{number.format(deals.length)} deals · {OWNERS.length} teammates</span>
        </div>
        <div className="top-actions">
          {progress && <span className="sync-badge">Saving {number.format(progress.total)} {progress.total === 1 ? 'deal' : 'deals'}</span>}
          {!progress && report?.issues.length > 0 && <span className="sync-badge">{number.format(report.issues.length)} need attention</span>}
          <span className="current-owner">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
              <circle cx="12" cy="8" r="3" />
              <path d="M6 19v-1a6 6 0 0 1 12 0v1" />
            </svg>
            {CURRENT_OWNER}
          </span>
          <Simulator settings={pipeline.settings} onChange={pipeline.configure} onSimulate={pipeline.simulate} target={simTarget} />
        </div>
      </header>

      <nav className="stages" aria-label="Filter by stage">
        {STAGES.map((option) => (
          <button type="button" key={option} aria-pressed={stage === option}
            onClick={() => filter(setStage, stage === option ? '' : option)}>
            <span>{option}</span>
            <strong>{number.format(summary.stages[option])}</strong>
          </button>
        ))}
      </nav>

      <div className="workspace-grid">
        <section className="pipeline" aria-label="Deals workspace">
          <div className="toolbar">
            <div className="views" aria-label="Deal views">
              {views.map(([key, label]) => <button type="button" key={key} aria-pressed={view === key}
                onClick={() => { filter(setView, key); setStage(''); setOwner('') }}>{label}</button>)}
            </div>
            <div className="filters">
              <select aria-label="Filter by owner" value={owner} onChange={(e) => filter(setOwner, e.target.value)}>
                <option value="">All owners</option>
                {OWNERS.map((option) => <option key={option}>{option}</option>)}
              </select>
              <select aria-label="Sort deals" value={order} onChange={(e) => { setOrder(e.target.value); setPage(0) }}>
                <option value="default">Deal order</option>
                <option value="due">Follow-up due</option>
                <option value="value">Highest value</option>
                <option value="oldest">Least recent</option>
              </select>
              <div className="search-wrap">
                <input ref={searchInput} type="search" aria-label="Search deals" placeholder="Search deals" value={search}
                  onChange={(e) => filter(setSearch, e.target.value)} />
                {!search && <kbd aria-hidden="true">/</kbd>}
              </div>
            </div>
          </div>

          <div className="panel table-panel">
            <div className={updates.size ? 'updates has-updates' : 'updates'}>
              <span role="status">{updates.size
                ? `${number.format(updates.size)} ${updates.size === 1 ? 'deal has' : 'deals have'} teammate updates. ${selectedCount ? 'Applying clears your selection.' : 'Apply when you’re ready.'}`
                : 'No queued teammate updates'}</span>
              {updates.size > 0 && <button type="button" className="primary" onClick={applyUpdates} disabled={busy}>Apply updates</button>}
            </div>
            <DealTable rows={rows} total={matching.length} page={page} pages={pages} first={first} onPage={setPage}
              selected={selected} onSelect={select} onSelectPage={selectPage} pending={pending} issues={issues}
              onRetry={pipeline.retry} busy={busy} onMove={startMove} onNavigate={navigateRow}
              focusIndex={focusIndex} scrollRef={scrollRef} />
          </div>

          <div className="bulk-bar">
            <strong aria-live="polite">{number.format(selectedCount)} selected</strong>
            <button type="button" className="bulk-link" disabled={!matching.length || searching}
              onClick={selectMatching}>Select all {number.format(matching.length)} matching</button>
            <div className="bulk-actions">
              <button type="button" disabled={!selectedCount || busy || searching} onClick={() => startMove([...selected])}>Move to stage</button>
              <button type="button" className="danger" disabled={!selectedCount || busy || searching} onClick={() => startMove([...selected], 'Lost')}>Mark Lost…</button>
              <button type="button" className="bulk-link" disabled={!selectedCount} onClick={() => setSelected(new Set())}>Clear</button>
            </div>
          </div>

          {progress && <div className="panel job" role="status">
            <strong>{progress.kind.includes('undo') ? 'Undoing moves' : 'Saving changes'}</strong>
            <progress aria-label="Deals processed" max={progress.total} value={progress.checked} />
            <span>{number.format(progress.checked)} / {number.format(progress.total)} processed</span>
          </div>}
          {report && <div className="panel job">
            <div className="job-copy" role="status">
              <strong>{number.format(report.saved)} {report.kind.endsWith('undo') ? 'restored' : 'saved'}
                {retryable.length > 0 && ` · ${number.format(retryable.length)} failed`}
                {conflicts > 0 && ` · ${number.format(conflicts)} ${conflicts === 1 ? 'conflict' : 'conflicts'}`}
                {report.unchanged > 0 && ` · ${number.format(report.unchanged)} already in stage`}</strong>
              {conflicts > 0 && <small>Newer teammate changes were kept. Review the latest stage before moving those deals again.</small>}
              {report.issues.some(({ status }) => status === 'offline') && <small>The simulator went offline. Reconnect and retry.</small>}
              {report.issues.some(({ status }) => status === 'unknown') && <small>Save outcome could not be confirmed.</small>}
            </div>
            {retryable.length > 0 && <button className="retry-small" type="button" onClick={() => pipeline.retry()}>Retry {number.format(retryable.length)} failed</button>}
            {undo.length > 0 && <button type="button" onClick={undoMove}>Undo last move</button>}
          </div>}
        </section>

        <aside className="panel keyboard" aria-label="Keyboard shortcuts">
          <h2>Keyboard</h2>
          <dl>{shortcuts.map(([label, ...keys]) => <div key={label}>
            <dt>{label}</dt><dd>{keys.map((key) => <kbd key={key}>{key}</kbd>)}</dd>
          </div>)}</dl>
        </aside>
      </div>
      {intent && <MoveDialog intent={intent} onClose={() => setIntent(null)} onConfirm={confirmMove} />}
    </main>
  )
}
