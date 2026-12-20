import assert from 'node:assert/strict'
import test from 'node:test'
import { createPipelineApi, DEFAULT_SIMULATION } from '../src/pipeline/api.js'
import { createDeals, mergeDeals, queryDeals, summarize } from '../src/pipeline/deals.js'

const initial = createDeals()
const noLatency = () => Promise.resolve()
const clean = { ...DEFAULT_SIMULATION, minLatency: 0, maxLatency: 0, failureRate: 0 }
const destinations = (ids, stage = 'Lost') => ids.map((id) => ({
  id, stage, expectedRevision: initial[id].revision,
}))

test('50,000 deals can be filtered, prioritized and paginated by the caller', () => {
  assert.equal(initial.length, 50_000)
  assert.equal(Object.values(summarize(initial).stages).reduce((a, b) => a + b), 50_000)
  const options = { search: '', view: 'due', stage: '', owner: '', order: 'due' }
  const focused = queryDeals(initial, options)
  assert.ok(focused.length > 50)
  assert.ok(focused.every((deal, index) => deal.dueIn <= 0
    && !['Won', 'Lost'].includes(deal.stage)
    && (!index || focused[index - 1].dueIn <= deal.dueIn)))
  assert.equal(queryDeals(initial, { ...options, view: 'all', search: 'Acme Corp' })[0].id, 0)
})

test('a partial save leaves successful deals committed and failed deals safe to retry', async () => {
  const samples = [0, 0.05, 0.9]
  const api = createPipelineApi(initial, { random: () => samples.shift() ?? 0.9, delay: noLatency })
  api.configure({ ...clean, failureRate: 10 })
  const [failed, saved] = await api.save(destinations([0, 1]))
  assert.equal(failed.status, 'failed')
  assert.equal(saved.status, 'saved')
  assert.equal(saved.deal.stage, 'Lost')
  api.configure(clean)
  const [retry, duplicate] = await api.save([failed.change, saved.change])
  assert.equal(retry.status, 'saved')
  assert.equal(duplicate.status, 'conflict')
})

test('a teammate edit while a save is in flight wins the revision check', async () => {
  let release
  const api = createPipelineApi(initial, { delay: () => new Promise(resolve => { release = resolve }) })
  const saving = api.save(destinations([0]))
  const changed = api.teammateChange(0)
  release()
  const [result] = await saving
  assert.equal(result.status, 'conflict')
  assert.equal(result.deal, changed)
})

test('undo restores the previous stage and preserves subsequent teammate edits', async () => {
  const api = createPipelineApi(initial, { delay: noLatency })
  api.configure(clean)
  const results = await api.save(destinations([0, 1]))
  const undo = results.map(({ deal, previousStage }) => ({
    id: deal.id, stage: previousStage, expectedRevision: deal.revision,
  }))
  const teammate = api.teammateChange(1)
  const [restored, conflicted] = await api.save(undo)
  assert.equal(restored.deal.stage, initial[0].stage)
  assert.equal(restored.deal.revision, 2)
  assert.equal(conflicted.deal, teammate)
  assert.equal(mergeDeals(initial, [teammate, results[1].deal])[1], teammate)
})

test('a 10,000-deal move reports progress, yields between batches and resumes after offline', async () => {
  let api
  let waitCalls = 0
  api = createPipelineApi(initial, { delay: async () => {
    waitCalls += 1
    if (waitCalls === 2) api.configure({ ...clean, offline: true })
  } })
  api.configure(clean)
  const bulk = queryDeals(initial, { search: '', view: 'all', owner: '', stage: 'New Lead', order: 'default' })
  assert.ok(bulk.length >= 9_990)
  const progress = []
  const results = await api.save(destinations(bulk.map(({ id }) => id)), count => progress.push(count))
  assert.equal(progress[0], 500)
  assert.equal(progress.at(-1), bulk.length)
  assert.equal(results.filter(({ status }) => status === 'saved').length, 500)
  const failures = results.filter(({ status }) => status === 'offline')
  assert.equal(failures.length, bulk.length - 500)
  api.configure(clean)
  assert.ok((await api.save(failures.map(({ change }) => change))).every(({ status }) => status === 'saved'))
})
