const seconds = (ms) => (ms / 1000).toLocaleString('en', { maximumFractionDigits: 2 })

export function Simulator({ settings, onChange, onSimulate, target }) {
  function update(key, value) {
    const next = { ...settings, [key]: value }
    if (key === 'minLatency') next.maxLatency = Math.max(value, next.maxLatency)
    if (key === 'maxLatency') next.minLatency = Math.min(value, next.minLatency)
    onChange(next)
  }

  return (
    <details className="simulator">
      <summary className="button">
        {settings.offline ? 'Simulator · Offline' : `Simulator · ${seconds(settings.minLatency)}–${seconds(settings.maxLatency)}s · ${settings.failureRate}% fail`}
      </summary>
      <div className="simulator-panel panel">
        <h2>Simulator</h2>
        <label>Minimum latency <output>{settings.minLatency} ms</output>
          <input type="range" aria-label="Minimum latency" min="0" max="5000" step="100" value={settings.minLatency} onChange={(e) => update('minLatency', e.target.valueAsNumber)} />
        </label>
        <label>Maximum latency <output>{settings.maxLatency} ms</output>
          <input type="range" aria-label="Maximum latency" min="0" max="5000" step="100" value={settings.maxLatency} onChange={(e) => update('maxLatency', e.target.valueAsNumber)} />
        </label>
        <label>Save failure rate <output>{settings.failureRate}%</output>
          <input type="range" aria-label="Save failure rate" min="0" max="100" value={settings.failureRate} onChange={(e) => update('failureRate', e.target.valueAsNumber)} />
        </label>
        <label>Teammate updates
          <select value={settings.updateInterval} onChange={(e) => update('updateInterval', Number(e.target.value))}>
            <option value="0">Manual only</option>
            <option value="2">Every 2 seconds</option>
            <option value="5">Every 5 seconds</option>
            <option value="10">Every 10 seconds</option>
          </select>
        </label>
        <label className="check-label">
          <input type="checkbox" checked={settings.offline} onChange={(e) => update('offline', e.target.checked)} />
          Simulate offline
        </label>
        <button type="button" onClick={() => onSimulate(target?.id)}>Simulate teammate edit</button>
        <small>{target ? `Targets ${target.company}` : 'Targets a random deal'}</small>
      </div>
    </details>
  )
}
