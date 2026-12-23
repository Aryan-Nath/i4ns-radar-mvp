import { Activity, ChartLine, Gauge, Info, LayoutDashboard, List, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'

const SECTIONS = [
  ['overview', 'Overview', LayoutDashboard],
  ['timeline', 'Timeline', SlidersHorizontal],
  ['measurements', 'Measurements', Gauge],
  ['comparison', 'Comparison', ChartLine],
  ['log', 'Activity log', List],
  ['updates', 'Forecast updates', Activity],
  ['about', 'About', Info],
] as const

export function SideNav({ ready }: { ready: boolean }) {
  const [active, setActive] = useState('overview')
  const sections = ready ? SECTIONS : SECTIONS.filter(([id]) => id === 'about')

  useEffect(() => {
    if (!ready) return
    function update() {
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      const passed = SECTIONS.filter(([id]) => {
        const top = document.getElementById(id)?.getBoundingClientRect().top
        return top !== undefined && top < window.innerHeight * 0.3
      })
      // The last sections may be too short to reach the top, so honor the link that was followed.
      const linked = SECTIONS.find(([id]) => `#${id}` === window.location.hash)?.[0]
      const linkedTop = linked ? document.getElementById(linked)?.getBoundingClientRect().top ?? -1 : -1
      setActive(window.scrollY < 8 ? 'overview'
        : atEnd ? (linked && linkedTop >= 0 && linkedTop < window.innerHeight ? linked : 'about')
        : passed.at(-1)?.[0] ?? 'overview')
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [ready])

  return (
    <header className="side">
      <div className="brand">
        <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
          <path d="M4 25a14 14 0 0 1 28 0M10 25a8 8 0 0 1 16 0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="18" cy="25" r="2.6" fill="var(--gold)" />
          <path d="M18 25 27.5 14.5" stroke="var(--gold)" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <span><strong>i4NS</strong><small>Environmental Research</small></span>
      </div>
      <nav aria-label="Dashboard sections">
        <ul>{sections.map(([id, label, Icon]) => <li key={id}>
          <a href={`#${id}`} aria-current={active === id && ready ? 'location' : undefined}>
            <Icon size={18} aria-hidden="true" />{label}
          </a>
        </li>)}</ul>
      </nav>
      <p className="side-note"><strong>Research prototype</strong> Replays historical NOAA data. Not for live operations.</p>
    </header>
  )
}
