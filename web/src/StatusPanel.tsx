import { CircleCheck, CircleDashed, TriangleAlert } from 'lucide-react'
import { formatValue, hourLabel, hourStates, LABELS, largestMiss, missingVariables, variableList, VARIABLES } from './simulation'
import type { Day, Frame, HourState } from './simulation'

const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric',
})

const HEADLINES: Record<Frame['status'], string> = {
  'Within bounds': 'Morning forecast is holding',
  'Deviation observed': 'Morning forecast may be off',
  'Deviation detected': 'Morning forecast is off',
  'Update active': 'Updated forecast available',
  'Observations unavailable': 'No readings this hour',
}

export function StatusPanel({ day, frame }: { day: Day; frame: Frame }) {
  const start = hourLabel(day.hours[0].hour)
  const now = hourLabel(frame.current.hour)
  const age = frame.elapsed.length - 1
  const missing = missingVariables(frame.current)
  const miss = largestMiss(day, frame.current, frame.flag?.variables)
  const headline = HEADLINES[frame.status]

  const summary = miss
    ? `${LABELS[miss.variable]} is ${formatValue(Math.abs(miss.difference), day.units[miss.variable] === '%' ? 'points' : day.units[miss.variable])} ${miss.difference > 0 ? 'above' : 'below'} the ${start} forecast.`
    : missing.length === VARIABLES.length ? 'The forecast cannot be checked until readings arrive.'
    : age === 0 ? 'The forecast starts from this hour’s readings.'
    : missing.length ? 'The readings that arrived are close to the forecast.'
    : `All readings are close to the ${start} forecast.`

  return (
    <section id="overview" className="status-panel" aria-labelledby="status-heading">
      <div>
        <h2 id="status-heading">{headline}</h2>
        <p>{summary}</p>
      </div>
      <WatchArc states={hourStates(day, frame)} age={age} start={start} end={hourLabel(day.hours[day.hours.length - 1].hour)} />
      <dl className="facts">
        <div><dt>Station</dt><dd>NOAA buoy {day.station}, off Delaware Bay</dd></div>
        <div><dt>Date</dt><dd>{dateFormat.format(new Date(`${day.date}T12:00:00Z`))}, Eastern time</dd></div>
        <div className={missing.length ? 'fact-warning' : undefined}>
          <dt>Readings</dt>
          <dd>
            {missing.length ? <TriangleAlert size={16} aria-hidden="true" /> : <CircleCheck size={16} aria-hidden="true" />}
            <span>{VARIABLES.length - missing.length} of {VARIABLES.length} received at {now}
              {missing.length > 0 && <>. Missing: {variableList(missing).toLowerCase()}</>}</span>
          </dd>
        </div>
      </dl>
      {/* Announces a change of state during playback, not every hour. */}
      <p className="sr-only" role="status">{headline}</p>
    </section>
  )
}

const CX = 160, CY = 158
const point = (radius: number, degrees: number) => {
  const angle = degrees * Math.PI / 180
  return `${(CX - radius * Math.cos(angle)).toFixed(2)} ${(CY - radius * Math.sin(angle)).toFixed(2)}`
}
function segment(index: number, count: number, inner: number, outer: number) {
  const step = 180 / count
  const from = index * step + 1, to = (index + 1) * step - 1
  return `M${point(inner, from)} L${point(outer, from)} A${outer} ${outer} 0 0 1 ${point(outer, to)} L${point(inner, to)} A${inner} ${inner} 0 0 0 ${point(inner, from)}Z`
}

/** One segment per forecast hour. Hours outside bounds are taller as well as gold. */
function WatchArc({ states, age, start, end }: { states: HourState[]; age: number; start: string; end: string }) {
  const count = (state: HourState) => states.filter(item => item === state).length
  const label = `Hours since the ${start} forecast: ${count('within')} within bounds, ${count('outside')} outside bounds, ${count('missing')} with missing readings, ${count('ahead')} still ahead.`
  return (
    <div className="watch">
      <div className="watch-dial">
        <svg viewBox="0 0 320 182" role="img" aria-label={label}>
          {states.map((state, i) => <path key={i} className={`hour ${state}${i === age ? ' now' : ''}`}
            d={segment(i, states.length, 110, state === 'outside' ? 150 : 134)} />)}
          <text x="38" y="177" textAnchor="middle">{start}</text>
          <text x="282" y="177" textAnchor="middle">{end}</text>
        </svg>
        <p className="watch-age"><strong>{age}<small> hr</small></strong><span>since the {start} forecast</span></p>
      </div>
      <ul className="watch-key" aria-hidden="true">
        <li><i className="within" />Within bounds</li>
        <li><i className="outside" />Outside</li>
        <li><CircleDashed size={13} />Missing data</li>
      </ul>
    </div>
  )
}
