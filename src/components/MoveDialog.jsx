import { useEffect, useRef, useState } from 'react'
import { STAGES, number } from '../pipeline/deals.js'

export function MoveDialog({ intent, onClose, onConfirm }) {
  const dialog = useRef(null)
  const [stage, setStage] = useState(intent.stage ?? '')

  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  const changes = stage ? intent.deals.filter((deal) => deal.stage !== stage) : []

  function submit(event) {
    event.preventDefault()
    if (changes.length) onConfirm(changes.map((deal) => ({
      id: deal.id, stage, expectedRevision: deal.revision,
    })))
  }

  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); onClose() }} aria-labelledby="move-title">
      <form onSubmit={submit}>
        <h2 id="move-title">{intent.deals.length === 1 ? `Move ${intent.deals[0].company}` : `Move ${number.format(intent.deals.length)} deals`}</h2>
        <label>Destination stage
          <select value={stage} onChange={(e) => setStage(e.target.value)}>
            <option value="">Choose a stage</option>
            {STAGES.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        {stage && <p>{changes.length
          ? `${number.format(changes.length)} ${changes.length === 1 ? 'deal' : 'deals'} will move to ${stage}.`
          : 'The selected deals are already in this stage.'}</p>}
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className={stage === 'Lost' ? 'danger' : 'primary'} disabled={!changes.length}>Confirm move</button>
        </div>
      </form>
    </dialog>
  )
}
