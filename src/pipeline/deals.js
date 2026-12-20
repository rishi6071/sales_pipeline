export const STAGES = ['New Lead', 'Contacted', 'Demo Done', 'Proposal Sent', 'Negotiation', 'Won', 'Lost']
export const PAGE_SIZE = 50
export const DEAL_COUNT = 50_000
export const number = new Intl.NumberFormat('en-IN')
export const CURRENT_OWNER = 'Priya Shah'
export const OWNERS = [CURRENT_OWNER, 'Daniel Kim', 'Maria Chen', 'Alex Morgan', 'Aisha Patel', 'Sam Rivera', 'Nina Park', 'Omar Khan', 'Taylor Lee', 'Eva Rossi', 'Noah Reed', 'Lena Cruz', 'Ravi Mehta', 'Maya Rao', 'Paul Diaz', 'Zoe Bell', 'Eli Cole', 'Ivy Young', 'Leo King', 'Mia Scott']

const companies = ['Acme', 'Northstar', 'Atlas', 'Meridian', 'Clearwater', 'Evergreen', 'Pinnacle', 'Beacon', 'Juniper', 'Summit', 'Sterling', 'Cedar', 'Horizon', 'Vantage', 'Orchard', 'Silverline', 'Brookfield', 'Redwood', 'Ironwood', 'Harbor']
const sectors = ['Software', 'Systems', 'Industries', 'Partners', 'Digital', 'Labs', 'Group', 'Studio', 'Ventures', 'Solutions', 'Analytics', 'Logistics', 'Services', 'Networks', 'Technologies', 'Works', 'Media']
const regions = ['India', 'APAC', 'Europe', 'US East', 'US West', 'Canada', 'UK', 'Nordics']
const firstDeals = [
  ['Acme Corp', 'Enterprise licence renewal', 500000, 4],
  ['Northstar Labs', 'Platform rollout', 340000, 3],
  ['Meridian Group', 'Sales team expansion', 275000, 2],
  ['Evergreen Digital', 'Annual subscription', 180000, 1],
  ['Atlas Systems', 'Pilot programme', 125000, 0],
  ['Beacon Partners', 'Regional deployment', 420000, 3],
]
const boundaries = [10000, 20000, 28000, 35000, 41000, 46000, 50000]
const open = (deal) => deal.stage !== 'Won' && deal.stage !== 'Lost'

/** @typedef {{ id: number, company: string, name: string, search: string, owner: string, value: number, stage: string, dueIn: number, closeIn: number, age: number, revision: number }} Deal */

/** @returns {Deal[]} */
export function createDeals() {
  return Array.from({ length: DEAL_COUNT }, (_, id) => {
    const seed = (Math.imul(id + 1, 2654435761) >>> 0)
    const featured = firstDeals[id]
    const group = (id * 8191) % DEAL_COUNT
    const company = featured?.[0] ?? [
      companies[id % companies.length],
      sectors[Math.floor(id / companies.length) % sectors.length],
      regions[Math.floor(id / (companies.length * sectors.length)) % regions.length],
    ].join(' ')
    const name = featured?.[1] ?? ['Annual subscription', 'Enterprise licences', 'Platform expansion', 'Pilot programme'][seed % 4]
    const owner = featured ? OWNERS[id % 3] : OWNERS[(seed >>> 8) % OWNERS.length]
    return {
      id, company, name, owner,
      search: `${company} ${name} ${owner} deal-${id + 1}`.toLowerCase(),
      value: featured?.[2] ?? (10 + ((seed >>> 12) % 991)) * 1_000,
      stage: STAGES[featured?.[3] ?? boundaries.findIndex((end) => group < end)],
      dueIn: featured ? id - 2 : ((seed >>> 17) % 76) - 10,
      closeIn: featured ? id + 2 : ((seed >>> 14) % 100) - 8,
      age: featured ? 10 + id : (seed >>> 4) % 181,
      revision: 0,
    }
  })
}

export function summarize(deals) {
  const stages = Object.fromEntries(STAGES.map((stage) => [stage, 0]))
  let due = 0
  let mine = 0
  for (const deal of deals) {
    stages[deal.stage] += 1
    if (open(deal) && deal.dueIn <= 0) due += 1
    if (deal.owner === CURRENT_OWNER) mine += 1
  }
  return { stages, due, mine }
}

export function queryDeals(deals, { search, view, stage, owner, order }) {
  const query = search.trim().toLowerCase()
  const matches = deals.filter((deal) => {
    if (stage && deal.stage !== stage) return false
    if (owner && deal.owner !== owner) return false
    if (view === 'due' && (!open(deal) || deal.dueIn > 0)) return false
    if (view === 'mine' && deal.owner !== CURRENT_OWNER) return false
    if (view === 'stale' && (!open(deal) || deal.age <= 14)) return false
    if (view === 'closing' && (!open(deal) || deal.closeIn < 0 || deal.closeIn > 7)) return false
    return !query || deal.search.includes(query)
  })
  if (order === 'due') matches.sort((a, b) => a.dueIn - b.dueIn || a.id - b.id)
  if (order === 'value') matches.sort((a, b) => b.value - a.value || a.id - b.id)
  if (order === 'oldest') matches.sort((a, b) => b.age - a.age || a.id - b.id)
  return matches
}

export function mergeDeals(deals, updates) {
  if (!updates.length) return deals
  const next = deals.slice()
  for (const deal of updates) {
    if (deal.revision > next[deal.id].revision) next[deal.id] = deal
  }
  return next
}
