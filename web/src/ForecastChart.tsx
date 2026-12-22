import { useEffect, useRef, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Table2 } from 'lucide-react'
import { buildChartRows, formatValue, LABELS, targetLabel } from './simulation'
import { MODEL_ERROR } from './trust'
import type { Day, Frame, Variable } from './simulation'

const SERIES = [
  ['actual', 'Buoy readings'],
  ['baseline', 'Morning forecast'],
  ['band', 'Forecast bounds'],
  ['update', 'Updated forecast'],
  ['range', 'Average miss of the update'],
] as const

export function ForecastChart({ day, frame, variable }: { day: Day; frame: Frame; variable: Variable }) {
  const [showTable, setShowTable] = useState(false)
  const plot = useRef<HTMLDivElement>(null)
  // Chrome treats Recharts' portal layers as tab stops. Only the chart itself should be one.
  useEffect(() => {
    const chart = plot.current
    if (!chart) return
    const skipLayers = () => chart.querySelectorAll('g[class^="recharts-zIndex-layer"]:not([tabindex])')
      .forEach(layer => layer.setAttribute('tabindex', '-1'))
    skipLayers()
    const observer = new MutationObserver(skipLayers)
    observer.observe(chart, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [showTable])
  const unit = day.units[variable]
  const rows = buildChartRows(day, frame, variable, MODEL_ERROR[variable].update)
  const ticks = rows.filter((_, i) => i % 3 === 0).map(row => row.time)
  const values = new Map(rows.map(row => [row.time, row]))
  const selectedLabel = targetLabel(frame.current.hour, day.date)
  const last = rows[rows.length - 1]
  const horizon = last.time.slice(0, 10) !== day.date ? ' +1d marks the following day.' : ''

  return (
    <section id="comparison" className="panel chart-panel" aria-labelledby="chart-heading">
      <div className="panel-heading chart-heading">
        <div>
          <h2 id="chart-heading">Forecast comparison</h2>
          <p>{LABELS[variable]} in {unit}, at {selectedLabel}</p>
        </div>
        <button className="button" aria-pressed={showTable} onClick={() => setShowTable(!showTable)}>
          <Table2 size={17} aria-hidden="true" /> Show as table
        </button>
      </div>
      {showTable ? <ChartTable rows={rows} day={day} variable={variable} /> : <>
      <ul className="legend" aria-label="Chart legend">
        {SERIES.map(([key, label]) => <li key={key}><span className={`swatch ${key}`} />{label}</li>)}
      </ul>
      <div ref={plot} className="chart-plot" role="group" aria-label={`Chart of ${LABELS[variable].toLowerCase()} forecast and readings in ${unit}. Use the left and right arrow keys to read each hour.`}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 680, height: 290 }}>
          <ComposedChart data={rows} margin={{ top: 26, right: 14, bottom: 2, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis dataKey="time" ticks={ticks} interval="preserveStartEnd" minTickGap={10}
              tickFormatter={time => targetLabel(time, day.date)} tickLine={false}
              axisLine={{ stroke: 'var(--grid)' }} padding={{ left: 7, right: horizon ? 25 : 13 }}
              tick={{ fill: 'var(--muted)', fontSize: 13 }} tickMargin={9} />
            <YAxis width={52} tickLine={false} axisLine={false}
              tick={{ fill: 'var(--muted)', fontSize: 13 }} tickCount={6}
              domain={['auto', 'auto']} tickFormatter={value => String(Math.round(value * 10) / 10)} />
            <Tooltip cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 4' }}
              content={({ active, label }) => {
                if (!active || typeof label !== 'string') return null
                const row = values.get(label)
                if (!row) return null
                return <div className="chart-tooltip">
                  <strong>{LABELS[variable]} at {targetLabel(label, day.date)}</strong>
                  <dl>
                    <div><dt>Reading</dt><dd>{formatValue(row.actual, unit)}</dd></div>
                    <div><dt>Morning forecast</dt><dd>{formatValue(row.baseline, unit)}</dd></div>
                    <div><dt>Bounds</dt><dd>{row.band ? `${formatValue(row.band[0])} to ${formatValue(row.band[1], unit)}` : '—'}</dd></div>
                    <div><dt>Updated forecast</dt><dd>{formatValue(row.update, unit)}</dd></div>
                  </dl>
                  {frame.flag?.time === label && <span className="warning-text">Alert confirmed this hour</span>}
                  {label > frame.current.hour && label.slice(0, 10) === day.date && <span>Reading not in yet</span>}
                </div>
              }} />
            <Area dataKey="band" stroke="none" fill="var(--band)" fillOpacity={1} activeDot={false} isAnimationActive={false} />
            <Area dataKey="range" stroke="none" fill="var(--blue)" fillOpacity={0.2} activeDot={false} isAnimationActive={false} />
            <ReferenceLine x={frame.current.hour} stroke="var(--control)" strokeDasharray="2 4"
              label={frame.flag?.time === frame.current.hour ? undefined : { value: 'Now', position: 'top', fill: 'var(--muted)', fontSize: 13 }} />
            {frame.flag && <ReferenceLine x={frame.flag.time} stroke="var(--alert-line)" strokeDasharray="6 4" strokeWidth={2}
              label={{ value: 'Alert', position: 'top', fill: 'var(--alert-ink)', fontSize: 13, fontWeight: 700 }} />}
            <Line dataKey="baseline" stroke="var(--baseline)" strokeDasharray="6 5" strokeWidth={2}
              dot={false} activeDot={false} isAnimationActive={false} />
            <Line dataKey="actual" stroke="var(--observed)" strokeWidth={2.5}
              dot={{ r: 4, fill: 'var(--observed)', stroke: 'var(--surface)', strokeWidth: 1.5 }} isAnimationActive={false} />
            <Line dataKey="update" stroke="var(--blue)" strokeWidth={2.5}
              dot={{ r: 4, fill: 'var(--surface)', stroke: 'var(--blue)', strokeWidth: 2.5 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-caption">Eastern time.{horizon}</p>
      </>}
    </section>
  )
}

function ChartTable({ rows, day, variable }: { rows: ReturnType<typeof buildChartRows>; day: Day; variable: Variable }) {
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label={`${LABELS[variable]} by hour`}>
      <table>
        <thead><tr>
          <th scope="col">Hour</th><th scope="col">Reading</th><th scope="col">Morning forecast</th>
          <th scope="col">Bounds</th><th scope="col">Updated forecast</th>
        </tr></thead>
        <tbody>{rows.map(row => <tr key={row.time}>
          <th scope="row">{targetLabel(row.time, day.date)}</th>
          <td>{formatValue(row.actual)}</td><td>{formatValue(row.baseline)}</td>
          <td>{row.band ? `${formatValue(row.band[0])} to ${formatValue(row.band[1])}` : '—'}</td>
          <td>{formatValue(row.update)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  )
}
