import { CalendarDays, ChevronLeft, ChevronRight, CircleAlert, LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ActivityLog } from './ActivityLog'
import { DayError, loadDay } from './api'
import { ForecastChart } from './ForecastChart'
import { About, AlertDetails, Measurements, NeuralForecast } from './ForecastDetails'
import { Playback, usePlayback } from './Playback'
import { SideNav } from './SideNav'
import { EXAMPLE_DATE, getFrame, shiftDate } from './simulation'
import type { Day, Variable } from './simulation'
import { StatusPanel } from './StatusPanel'

type DayRequest = { date: string }
type Result = { request: DayRequest } & ({ day: Day } | { error: Error })

export function App() {
  const [request, setRequest] = useState<DayRequest>({ date: EXAMPLE_DATE })
  const [result, setResult] = useState<Result>()
  const { date } = request
  const previousDate = shiftDate(date, -1)
  const nextDate = shiftDate(date, 1)
  const current = result?.request === request ? result : undefined
  const day = current && 'day' in current ? current.day : undefined
  const error = current && 'error' in current ? current.error : undefined
  const unavailable = error instanceof DayError && error.status === 404

  useEffect(() => {
    if (!request.date) return
    const controller = new AbortController()
    loadDay(request.date, controller.signal).then(
      day => { if (!controller.signal.aborted) setResult({ request, day }) },
      error => { if (!controller.signal.aborted) setResult({ request, error }) },
    )
    return () => controller.abort()
  }, [request])

  function chooseDate(date: string) {
    setRequest({ date })
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main">Skip to dashboard</a>
      <SideNav ready={!!day} />
      <main id="main" className="dashboard" tabIndex={-1}>
        <div className="intro">
          <div>
            <h1>Environmental Forecast Monitor</h1>
            <p>See when conditions drift from the morning forecast, and what the update says.</p>
          </div>
          <div className="date-controls">
            <label htmlFor="historic-date">Historical date</label>
            <div className="date-row">
              <button className="button icon-button" title="Previous day" aria-label="Previous day" disabled={!previousDate} onClick={() => previousDate && chooseDate(previousDate)}><ChevronLeft size={18} aria-hidden="true" /></button>
              <input id="historic-date" type="date" value={date} onChange={event => chooseDate(event.target.value)} />
              <button className="button icon-button" title="Next day" aria-label="Next day" disabled={!nextDate} onClick={() => nextDate && chooseDate(nextDate)}><ChevronRight size={18} aria-hidden="true" /></button>
              <button className="button demo-button" onClick={() => chooseDate(EXAMPLE_DATE)}>Demo day</button>
            </div>
          </div>
        </div>
        {day ? <Simulation day={day} /> : <>
          <section className="panel load-state" aria-live="polite">
            {error ? <>
              <CircleAlert className="warning-text" size={26} aria-hidden="true" />
              <h2>{unavailable ? 'No observations available' : 'Could not load the simulation'}</h2>
              <p>{error.message}</p>
              <button className="button" onClick={() => chooseDate(unavailable ? EXAMPLE_DATE : date)}>
                {unavailable ? 'Load demo day' : 'Try again'}
              </button>
            </> : date ? <>
              <LoaderCircle className="spinner" size={26} aria-hidden="true" />
              <h2>Loading historical day</h2>
              <p>Retrieving NOAA observations and forecast data.</p>
            </> : <>
              <CalendarDays size={26} aria-hidden="true" />
              <h2>Select a historical date</h2>
              <button className="button" onClick={() => chooseDate(EXAMPLE_DATE)}>Load demo day</button>
            </>}
          </section>
          <About />
        </>}
        <footer className="footer">
          <span>i4NS, Innovation for National Security</span>
          <span>Data: NOAA National Data Buoy Center, station 44009</span>
        </footer>
      </main>
    </div>
  )
}

function Simulation({ day }: { day: Day }) {
  const playback = usePlayback(day.hours.length - 1)
  const [variable, setVariable] = useState<Variable>('wind')
  const frame = getFrame(day, playback.index)
  return <>
    <div className="top-grid">
      <StatusPanel day={day} frame={frame} />
      <div className="top-stack">
        <Playback day={day} frame={frame} playback={playback} />
        <AlertDetails day={day} frame={frame} />
      </div>
    </div>
    <Measurements day={day} frame={frame} variable={variable} onSelect={setVariable} />
    <div className="analysis-grid">
      <ForecastChart day={day} frame={frame} variable={variable} />
      <ActivityLog day={day} frame={frame} onSelect={playback.select} />
    </div>
    <NeuralForecast day={day} frame={frame} variable={variable} />
    <About day={day} />
  </>
}
