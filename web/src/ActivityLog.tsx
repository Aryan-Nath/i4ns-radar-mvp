import { Activity, CircleAlert, CircleDashed, FileText, TriangleAlert, Waves } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { buildEvents, hourLabel } from './simulation'
import type { Day, Frame } from './simulation'

const ICONS = { baseline: FileText, observation: Waves, deviation: TriangleAlert, alert: CircleAlert, update: Activity }

export function ActivityLog({ day, frame, onSelect }: {
  day: Day; frame: Frame; onSelect: (index: number) => void
}) {
  const events = buildEvents(day, frame).reverse()
  const scroller = useRef<HTMLOListElement>(null)

  useLayoutEffect(() => {
    const list = scroller.current
    if (list) list.scrollTop = 0
  }, [frame.current.hour])

  return (
    <section id="log" className="panel activity-panel" aria-labelledby="activity-heading">
      <div className="panel-heading">
        <div>
          <h2 id="activity-heading">Activity log</h2>
          <p>Newest first, up to {hourLabel(frame.current.hour)}. Select an entry to go to that hour.</p>
        </div>
      </div>
      <ol className="events" ref={scroller}>
        {events.map(event => {
          const Icon = event.missing ? CircleDashed : ICONS[event.kind]
          return <li key={`${event.time}-${event.kind}`}>
            <button className="event" onClick={() => onSelect(event.index)}>
              <span className={`event-icon ${event.missing ? 'missing' : event.kind}`}><Icon size={16} aria-hidden="true" /></span>
              <span className="event-text"><strong>{event.title}</strong><small>{event.detail}</small></span>
              <time dateTime={event.time}>{hourLabel(event.time)}</time>
            </button>
          </li>
        })}
      </ol>
    </section>
  )
}
