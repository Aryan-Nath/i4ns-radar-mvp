export const VARIABLES = ['wind', 'temp', 'rh', 'sea', 'pres'] as const
export type Variable = (typeof VARIABLES)[number]
export const LABELS: Record<Variable, string> = {
  wind: 'Wind speed',
  temp: 'Air temperature',
  rh: 'Relative humidity',
  sea: 'Sea temperature',
  pres: 'Atmospheric pressure',
}
export const EXAMPLE_DATE = '2024-12-04'

type Measurement = {
  forecast: number | null
  lo: number | null
  hi: number | null
  actual: number | null
  in_bounds: boolean | null
  nn_updated: number | null
}
type Hour = { hour: string; vars: Record<Variable, Measurement> }
type Flag = {
  time: string
  variables: Variable[]
  values: Partial<Record<Variable, number>>
  bounds: Partial<Record<Variable, [number, number]>>
}
type ForecastPath = {
  hours: string[]
  vars: Record<Variable, (number | null)[]>
}
export type Day = {
  date: string
  station: string
  hours: Hour[]
  flag: Flag | null
  nn_paths: Record<string, ForecastPath>
  units: Record<Variable, string>
  timezone: string
  bounds_rule: {
    persist_hours: number
    half_width: Record<Variable, number>
    wind_note: string
    source: string
  }
}

export type IssuedPath = ForecastPath & { origin: string }
export type Event = {
  index: number
  time: string
  kind: 'baseline' | 'observation' | 'deviation' | 'alert' | 'update'
  title: string
  detail: string
  missing?: boolean
}
export type HourState = 'within' | 'outside' | 'missing' | 'ahead'

export const hourLabel = (time: string) => time.slice(11, 16)
export const targetLabel = (time: string, date: string) =>
  hourLabel(time) + (time.slice(0, 10) === date ? '' : ' +1d')
export function variableList(variables: Variable[]) {
  const names = variables.map((variable, i) => i ? LABELS[variable].toLowerCase() : LABELS[variable])
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? ''
}

// A forecast minus its tolerance can fall outside what is physically possible.
const LIMITS: Partial<Record<Variable, [number, number]>> = { wind: [0, Infinity], rh: [0, 100] }
export function displayRange(variable: Variable, [lo, hi]: [number, number]): [number, number] {
  const [min, max] = LIMITS[variable] ?? [-Infinity, Infinity]
  return [Math.max(min, Math.min(max, lo)), Math.max(min, Math.min(max, hi))]
}

export function displayValue(variable: Variable, value: number | null | undefined) {
  if (value == null) return null
  const [min, max] = LIMITS[variable] ?? [-Infinity, Infinity]
  return Math.max(min, Math.min(max, value))
}

export const missingVariables = (row: Hour) =>
  VARIABLES.filter(variable => row.vars[variable].actual === null)

export function hourStates(day: Day, frame: Frame): HourState[] {
  return day.hours.map((row, index) => {
    if (index >= frame.elapsed.length) return 'ahead'
    if (VARIABLES.some(variable => row.vars[variable].in_bounds === false)) return 'outside'
    return missingVariables(row).length ? 'missing' : 'within'
  })
}

/** The reading furthest from the morning forecast for its tolerance. Variables behind an alert come first. */
export function largestMiss(day: Day, row: Hour, alerted: Variable[] = []) {
  return VARIABLES.flatMap(variable => {
    const { actual, forecast, in_bounds } = row.vars[variable]
    if (actual === null || forecast === null || in_bounds !== false) return []
    const difference = actual - forecast
    return [{ variable, difference, ratio: Math.abs(difference) / day.bounds_rule.half_width[variable] }]
  }).sort((a, b) =>
    Number(alerted.includes(b.variable)) - Number(alerted.includes(a.variable)) || b.ratio - a.ratio)[0]
}

const numberFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  useGrouping: false,
})
export function formatValue(value: number | null | undefined, unit = '') {
  return value == null ? '—' : numberFormat.format(value) + (unit ? ` ${unit}` : '')
}

export function shiftDate(date: string, offset: number) {
  const day = new Date(`${date}T12:00:00Z`)
  if (!Number.isFinite(day.getTime())) return null
  day.setUTCDate(day.getUTCDate() + offset)
  const year = day.getUTCFullYear()
  return year >= 1 && year <= 9999 ? day.toISOString().slice(0, 10) : null
}

export function getFrame(day: Day, index: number) {
  const elapsed = day.hours.slice(0, index + 1)
  const current = elapsed[elapsed.length - 1]
  const flag = day.flag && day.flag.time <= current.hour ? day.flag : null
  const paths = flag
    ? Object.entries(day.nn_paths)
        .filter(([origin]) => origin >= flag.time && origin <= current.hour)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([origin, path]) => ({ origin, ...path }))
    : []
  const path = paths.at(-1)
  const misses = VARIABLES.filter(variable => current.vars[variable].in_bounds === false)
  const assessed = VARIABLES.some(variable => {
    const row = current.vars[variable]
    return row.in_bounds !== null && row.forecast !== null
  })
  const status = path ? 'Update active'
    : flag ? 'Deviation detected'
    : misses.length ? 'Deviation observed'
    : assessed ? 'Within bounds' : 'Observations unavailable'

  // Verifying the selected hour requires a forecast issued before its observation.
  const priorPath = paths.findLast(candidate => candidate.hours.includes(current.hour))
  const priorLead = priorPath?.hours.indexOf(current.hour) ?? -1

  return { elapsed, current, flag, paths, path, status, priorPath, priorLead }
}

export type Frame = ReturnType<typeof getFrame>

export function buildChartRows(day: Day, frame: Frame, variable: Variable, errors: number[] = []) {
  const baseline = new Map(day.hours.map(row => [row.hour, row.vars[variable]]))
  const observed = new Map(frame.elapsed.map(row => [row.hour, row.vars[variable].actual]))
  const path = frame.path
  const predictions = new Map(path?.hours.map((hour, index) =>
    [hour, displayValue(variable, path.vars[variable][index])] as const))
  const ranges = new Map<string, [number, number]>()
  path?.hours.forEach((hour, lead) => {
    const value = path.vars[variable][lead]
    if (value != null && errors[lead] != null)
      ranges.set(hour, displayRange(variable, [value - errors[lead], value + errors[lead]]))
  })
  // Open the range from the reading the update started from.
  const start = path && observed.get(path.origin)
  if (path && ranges.size && start != null) ranges.set(path.origin, [start, start])
  const times = [...new Set([...baseline.keys(), ...predictions.keys()])].sort()
  return times.map(time => {
    const row = baseline.get(time)
    return {
      time,
      baseline: row?.forecast ?? null,
      band: row?.lo != null && row.hi != null ? displayRange(variable, [row.lo, row.hi]) : null,
      actual: observed.get(time) ?? null,
      update: predictions.get(time) ?? null,
      range: ranges.get(time) ?? null,
    }
  })
}

export function buildEvents(day: Day, frame: Frame): Event[] {
  const first = frame.elapsed[0].hour
  const last = day.hours[day.hours.length - 1].hour
  const events: Event[] = [{
    index: 0, time: first, kind: 'baseline', title: 'Morning forecast issued',
    detail: `Covers ${hourLabel(first)} to ${hourLabel(last)}.`,
  }]
  const paths = new Map(frame.paths.map(path => [path.origin, path]))
  frame.elapsed.forEach((row, index) => {
    const time = row.hour
    const missing = missingVariables(row)
    const count = VARIABLES.length - missing.length
    events.push({
      index, time, kind: 'observation', missing: missing.length > 0,
      title: !count ? 'No readings received' : missing.length ? 'Some readings missing' : 'Buoy readings received',
      detail: !count ? 'Nothing arrived from the buoy this hour.'
        : missing.length ? `${variableList(missing)} did not arrive.` : `All ${count} variables reported.`,
    })
    const misses = VARIABLES.filter(variable => row.vars[variable].in_bounds === false)
    if (misses.length) events.push({
      index, time, kind: 'deviation', title: 'Reading outside bounds',
      detail: variableList(misses),
    })
    if (frame.flag?.time === time) events.push({
      index, time, kind: 'alert', title: 'Alert: forecast deviation confirmed',
      detail: variableList(frame.flag.variables),
    })
    const path = paths.get(time)
    if (path) events.push({
      index, time, kind: 'update', title: 'Forecast updated',
      detail: `Covers ${targetLabel(path.hours[0], day.date)} to ${targetLabel(path.hours[path.hours.length - 1], day.date)}.`,
    })
  })
  return events
}
