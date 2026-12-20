import { STAGES } from './deals.js'

export const DEFAULT_SIMULATION = {
  minLatency: 300,
  maxLatency: 1500,
  failureRate: 10,
  updateInterval: 0,
  offline: false,
}

const BATCH_SIZE = 500
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** @typedef {{ id: number, stage: string, expectedRevision: number }} Change */

/** The mock server owns canonical revisions. Reads and writes return immutable records. */
export function createPipelineApi(initialDeals, { random = Math.random, delay = wait } = {}) {
  const records = initialDeals.slice()
  const listeners = new Set()
  let settings = DEFAULT_SIMULATION

  function teammateChange(id = Math.floor(random() * records.length)) {
    const current = records[id]
    if (!current) return
    const stage = STAGES[(STAGES.indexOf(current.stage) + 1) % STAGES.length]
    const updated = { ...current, stage, age: 0, revision: current.revision + 1 }
    records[id] = updated
    listeners.forEach((listener) => listener(updated))
    return updated
  }

  /** @param {Change[]} changes */
  async function save(changes, onProgress = () => {}) {
    const { minLatency, maxLatency, failureRate } = settings
    const latency = minLatency + random() * (maxLatency - minLatency)
    await delay(latency)
    const results = []
    for (let start = 0; start < changes.length; start += BATCH_SIZE) {
      if (start > 0) await delay(0)
      const end = Math.min(start + BATCH_SIZE, changes.length)
      for (let index = start; index < end; index++) {
        const change = changes[index]
        const current = records[change.id]
        if (settings.offline) {
          results.push({ change, status: 'offline' })
        } else if (current.revision !== change.expectedRevision) {
          results.push({ change, status: 'conflict', deal: current })
        } else if (current.stage === change.stage) {
          results.push({ change, status: 'unchanged', deal: current })
        } else if (failureRate > 0 && random() * 100 < failureRate) {
          results.push({ change, status: 'failed' })
        } else {
          const updated = { ...current, stage: change.stage, age: 0, revision: current.revision + 1 }
          records[change.id] = updated
          results.push({ change, status: 'saved', deal: updated, previousStage: current.stage })
        }
      }
      onProgress(end)
    }
    return results
  }

  return {
    save,
    teammateChange,
    configure(next) { settings = next },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
