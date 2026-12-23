import { CircleAlert, CircleCheck, CircleDashed, Droplets, Gauge, Thermometer, TriangleAlert, Waves, Wind } from 'lucide-react'
import { displayRange, displayValue, formatValue, hourLabel, LABELS, missingVariables, targetLabel, variableList, VARIABLES } from './simulation'
import { MODEL_ERROR, outsideTraining, TEST_YEAR, TRAIN_YEAR } from './trust'
import type { Day, Frame, Variable } from './simulation'

const ICONS = { wind: Wind, temp: Thermometer, rh: Droplets, sea: Waves, pres: Gauge }
const signed = (value: number | null, unit: string) =>
  (value !== null && value >= 0.05 ? '+' : '') + formatValue(value, unit)

export function Measurements({ day, frame, variable, onSelect }: {
  day: Day; frame: Frame; variable: Variable; onSelect: (value: Variable) => void
}) {
  return (
    <section id="measurements" className="measurements" aria-labelledby="measurements-heading">
      <div className="section-heading">
        <h2 id="measurements-heading">Environmental measurements</h2>
        <p>Select one to see it in the chart below.</p>
      </div>
      <div className="measurement-grid" role="group" aria-label="Chart variable">
        {VARIABLES.map(key => {
          const row = frame.current.vars[key]
          const unit = day.units[key]
          const difference = row.actual != null && row.forecast != null ? row.actual - row.forecast : null
          const source = frame.priorPath
          const prediction = source?.vars[key][frame.priorLead]
          const Icon = ICONS[key]
          const [status, StatusIcon, tone] = row.actual === null ? ['No reading received', CircleDashed, 'missing'] as const
            : row.forecast === null ? ['No forecast to compare', CircleDashed, 'missing'] as const
            : row.in_bounds === false ? ['Outside bounds', TriangleAlert, 'outside'] as const
            : ['Within bounds', CircleCheck, 'within'] as const

          return (
            <button key={key} className="measurement" aria-pressed={variable === key} onClick={() => onSelect(key)}>
              <span className="measure-name"><Icon size={18} aria-hidden="true" /> {LABELS[key]}</span>
              <span className="measure-observation">{formatValue(row.actual)} <small>{unit}</small></span>
              <span className={`measure-status ${tone}`}><StatusIcon size={16} aria-hidden="true" />{status}</span>
              <BoundsBar difference={difference} halfWidth={day.bounds_rule.half_width[key]} outside={row.in_bounds === false} />
              <span className="measure-comparison">
                <span><span>Morning forecast</span><strong>{formatValue(row.forecast)}</strong></span>
                <span><span>Difference</span><strong>{signed(difference, unit === '%' ? 'pts' : '')}</strong></span>
                {source && <span><span>{hourLabel(source.origin)} update said</span><strong>{formatValue(displayValue(key, prediction))}</strong></span>}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

/** Where the reading sits against the forecast (center tick) and its bounds (band). */
function BoundsBar({ difference, halfWidth, outside }: { difference: number | null; halfWidth: number; outside: boolean }) {
  const span = 2.5
  const position = difference === null ? null : 50 + Math.max(-span, Math.min(span, difference / halfWidth)) / span * 46
  return (
    <span className="bounds-bar" aria-hidden="true">
      <i className="bounds-band" /><i className="bounds-center" />
      {position !== null && <i className={`bounds-dot${outside ? ' outside' : ''}`} style={{ left: `${position}%` }} />}
    </span>
  )
}

export function AlertDetails({ day, frame }: { day: Day; frame: Frame }) {
  const flag = frame.flag
  const hours = day.bounds_rule.persist_hours
  if (!flag) {
    const misses = VARIABLES.filter(variable => frame.current.vars[variable].in_bounds === false)
    const missing = missingVariables(frame.current)
    return (
      <section className={`panel alert-panel ${misses.length || missing.length ? 'watching' : 'quiet'}`} aria-labelledby="alert-heading">
        {misses.length || missing.length ? <TriangleAlert size={24} aria-hidden="true" /> : <CircleCheck size={24} aria-hidden="true" />}
        <div>
          <h2 id="alert-heading">{misses.length ? 'Watching a possible deviation' : missing.length ? 'No alert, but readings are missing' : 'No alert'}</h2>
          <p>{misses.length ? `${variableList(misses)} outside bounds this hour. ` : ''}{missing.length ? `${variableList(missing)} cannot be checked this hour. ` : ''}An alert is raised when the same variable is outside bounds for {hours} hours in a row.</p>
        </div>
      </section>
    )
  }
  const flagRow = day.hours.find(row => row.hour === flag.time)
  return (
    <section className="panel alert-panel" aria-labelledby="alert-heading">
      <CircleAlert size={24} aria-hidden="true" />
      <div>
        <h2 id="alert-heading">Forecast deviation detected at {hourLabel(flag.time)}</h2>
        <p>{variableList(flag.variables)} outside bounds for {hours} hours in a row.
          {flag.variables.includes('wind') && ' Light winds are ignored.'}</p>
        <ul className="alert-values">
          {flag.variables.map(variable => {
            const unit = day.units[variable]
            const range = flag.bounds[variable] && displayRange(variable, flag.bounds[variable])
            return <li key={variable}>
              <strong>{LABELS[variable]}</strong>
              <span>Reading<b>{formatValue(flag.values[variable], unit)}</b></span>
              <span>Morning forecast<b>{formatValue(flagRow?.vars[variable].forecast, unit)}</b></span>
              {range && <span>Bounds<b>{formatValue(range[0])} to {formatValue(range[1], unit)}</b></span>}
            </li>
          })}
        </ul>
      </div>
    </section>
  )
}

export function NeuralForecast({ day, frame, variable }: { day: Day; frame: Frame; variable: Variable }) {
  const path = frame.path
  const baseline = new Map(day.hours.map(row => [row.hour, row.vars]))
  const unfamiliar = outsideTraining(frame)
  return (
    <section id="updates" className="panel neural-panel" aria-labelledby="neural-heading">
      <div className="panel-heading">
        <div>
          <h2 id="neural-heading">Neural forecast updates</h2>
          <p>{path ? `Latest update issued at ${hourLabel(path.origin)}. It covers the next ${path.hours.length} hours.`
            : frame.flag ? 'The alert is confirmed, but the model cannot run yet. It needs six hours of complete readings.'
            : 'The model issues an update once an alert is confirmed.'}</p>
        </div>
      </div>
      {path && <div className="neural-grid">
        <TrustPanel variable={variable} unit={day.units[variable]} />
        <div className="neural-table">
          {unfamiliar.length > 0 && <p className="caution"><TriangleAlert size={18} aria-hidden="true" />
            <span><strong>Use with caution.</strong> {variableList(unfamiliar)} is outside anything the model saw in training, so it may miss by more than shown.</span></p>}
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Updated forecast by hour">
            <table>
              <thead><tr>
                <th scope="col">Hour</th>
                {VARIABLES.map(key => <th scope="col" key={key} className={key === variable ? 'selected' : undefined}>
                  {LABELS[key]} <span>({day.units[key]})</span></th>)}
              </tr></thead>
              <tbody>{path.hours.map((time, lead) => {
                const morning = baseline.get(time)
                return <tr key={time}>
                  <th scope="row">{targetLabel(time, day.date)}<span>{lead + 1} hr ahead</span></th>
                  {VARIABLES.map(key => <td key={key} className={key === variable ? 'selected' : undefined}>
                    <strong>{formatValue(displayValue(key, path.vars[key][lead]))}</strong> <span className="miss">±{formatValue(MODEL_ERROR[key].update[lead])}</span>
                    {morning && <span className="was">Morning: {formatValue(morning[key].forecast)}</span>}
                  </td>)}
                </tr>
              })}</tbody>
            </table>
          </div>
          <p className="chart-caption">± is the update’s average miss at that many hours ahead. The morning forecast ends at {hourLabel(day.hours[day.hours.length - 1].hour)}.</p>
        </div>
      </div>}
    </section>
  )
}

function TrustPanel({ variable, unit: rawUnit }: { variable: Variable; unit: string }) {
  const { update, forecast } = MODEL_ERROR[variable]
  const unit = rawUnit === '%' ? 'points' : rawUnit
  const bars = [
    ['Update, 1 hour ahead', update[0], 'update'],
    [`Update, ${update.length} hours ahead`, update[update.length - 1], 'update'],
    ['Morning forecast', forecast[0], 'morning'],
  ] as const
  const max = Math.max(...bars.map(([, value]) => value))
  return (
    <div className="trust">
      <h3>How far off is it usually?</h3>
      <p>{LABELS[variable]}, average miss on alert days in {TEST_YEAR}</p>
      <dl>{bars.map(([label, value, kind]) => <div key={label}>
        <dt>{label}</dt><dd>{formatValue(value, unit)}</dd>
        <span className={`trust-bar ${kind}`} style={{ width: `${value / max * 100}%` }} aria-hidden="true" />
      </div>)}</dl>
    </div>
  )
}

export function About({ day }: { day?: Day }) {
  return (
    <details id="about" className="panel about">
      <summary>About this research prototype</summary>
      <div className="about-body">
        <p><strong>Observations.</strong> The simulation replays historical hourly NOAA National Data Buoy Center measurements from station 44009 off Delaware Bay. Relative humidity is derived from air temperature and dew point.</p>
        <p><strong>Morning forecast and alert.</strong> The stand-in forecast starts from the 08:00 observation and follows the typical monthly hourly pattern calculated from 2023 buoy data. The system confirms a deviation when the same variable meets its rule for {day?.bounds_rule.persist_hours ?? 2} consecutive hours. Wind has a minimum-speed condition, and the other bounds are empirical.</p>
        {day && <p className="muted">Threshold source: {day.bounds_rule.source}. {day.bounds_rule.wind_note}.</p>}
        <p><strong>Average miss.</strong> The ± values come from replaying alert days in {TEST_YEAR}, a year the model was not trained on ({TRAIN_YEAR} was used for training). For wind, simply assuming the latest reading stays the same misses by {formatValue(MODEL_ERROR.wind.hold[0], 'mph')} one hour ahead and {formatValue(MODEL_ERROR.wind.hold[5], 'mph')} six hours ahead. The model misses by {formatValue(MODEL_ERROR.wind.update[0], 'mph')} and {formatValue(MODEL_ERROR.wind.update[5], 'mph')}.</p>
        <p><strong>Model and scope.</strong> A PyTorch neural network uses six hours of recent observations and the baseline to forecast the next one to six hours of the five environmental variables. The dashboard simulates a daily forecast using archived data. Live operations are outside its scope. Radar detection range, propagation loss, and coverage are outside the model’s scope. The long-term research goal is more responsive radar-performance estimation as atmospheric conditions change.</p>
      </div>
    </details>
  )
}
