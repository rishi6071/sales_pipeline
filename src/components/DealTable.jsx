import { useEffect, useRef } from 'react'
import { CURRENT_OWNER, STAGES, number } from '../pipeline/deals.js'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

const columns = ['Deal', 'Value', 'Owner', 'Stage', 'Why now', 'Last activity', 'Save status']

function whyNow(deal) {
  if (deal.stage === 'Won' || deal.stage === 'Lost') return 'Closed'
  if (deal.dueIn < 0) return `${-deal.dueIn}d overdue`
  if (deal.dueIn === 0) return 'Follow-up due today'
  if (deal.closeIn >= 0 && deal.closeIn <= 7) return deal.closeIn === 0 ? 'Closes today' : `Closes in ${deal.closeIn}d`
  if (deal.age > 14) return `No activity for ${deal.age}d`
  return `Follow-up in ${deal.dueIn}d`
}

export function StagePill({ stage }) {
  return <span className={`stage-pill stage-${STAGES.indexOf(stage)}`}>{stage}</span>
}

export function DealTable({
  rows, total, page, pages, first, onPage, selected, onSelect, onSelectPage,
  pending, issues, onRetry, busy, onMove, onNavigate, focusIndex, scrollRef,
}) {
  const headerCheck = useRef(null)
  const pageCount = rows.reduce((count, deal) => count + Number(selected.has(deal.id)), 0)

  useEffect(() => {
    if (headerCheck.current) headerCheck.current.indeterminate = pageCount > 0 && pageCount < rows.length
  }, [pageCount, rows.length])

  return (
    <>
      <div className="table-scroll" ref={scrollRef}>
        <table aria-label="Pipeline deals">
          <thead>
            <tr>
              <th className="check-cell" scope="col">
                <input ref={headerCheck} type="checkbox" aria-label="Select all deals on this page" disabled={!rows.length}
                  checked={rows.length > 0 && pageCount === rows.length} onChange={(e) => onSelectPage(e.target.checked)} />
              </th>
              {columns.map((column) => <th key={column} scope="col">{column}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((deal, index) => {
              const status = issues.get(deal.id)
              const stage = pending.get(deal.id)
              const retryable = status === 'failed' || status === 'offline'
              return (
                <tr key={deal.id} className={status ? 'has-error' : selected.has(deal.id) ? 'is-selected' : undefined}>
                  <td className="check-cell">
                    <input data-row-checkbox={index} type="checkbox" aria-label={`Select ${deal.company}, deal ${deal.id + 1}`}
                      checked={selected.has(deal.id)} onChange={(e) => onSelect(deal.id, e.target.checked)}
                      onFocus={() => { focusIndex.current = index }}
                      onKeyDown={(e) => onNavigate(e, index)} />
                  </td>
                  <th scope="row">
                    <button type="button" className="deal-link" aria-label={`Move ${deal.company}`} onClick={() => onMove([deal.id])}
                      aria-disabled={busy}>{deal.company}</button>
                    <small>{deal.name}</small>
                  </th>
                  <td className="numeric">{currency.format(deal.value)}</td>
                  <td>{deal.owner === CURRENT_OWNER ? 'Priya S. (you)' : deal.owner}</td>
                  <td><StagePill stage={stage ?? deal.stage} /></td>
                  <td className={deal.dueIn <= 0 && !['Won', 'Lost'].includes(deal.stage) ? 'attention' : undefined}>{whyNow(deal)}</td>
                  <td>{deal.age === 0 ? 'Today' : `${deal.age}d ago`}</td>
                  <td>
                    {stage ? <span className="saving">Saving…</span>
                      : retryable ? <button type="button" className="retry-small" disabled={busy} onClick={() => onRetry(deal.id)}>Retry</button>
                        : status === 'conflict' ? <span className="error-text">Changed by teammate</span>
                          : status ? <span className="error-text">Check save</span>
                            : <span className="saved">Saved</span>}
                  </td>
                </tr>
              )
            })}
            {!rows.length && <tr><td colSpan={8} className="empty">No deals match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="table-footer">
        <span>{total ? `Rows ${number.format(first + 1)}–${number.format(first + rows.length)} of ${number.format(total)}` : '0 matching deals'}</span>
        <div className="pager">
          <button type="button" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Previous page">‹</button>
          <span>Page {number.format(page + 1)} of {number.format(pages)}</span>
          <button type="button" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">›</button>
        </div>
      </div>
    </>
  )
}
