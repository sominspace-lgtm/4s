'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from '@/components/ui/Icon'
import IconButton from '@/components/ui/IconButton'
import type { SectionConfig } from '@/components/ui/SectionCustomizer'
import { moveId, orderBy, TODAY_ITEMS, type Arrangement } from '@/lib/utils/arrange'

// Re-exported so every existing importer (DashboardClient, app/dashboard/
// page.tsx, saveLayout.ts) keeps working unchanged — the type itself now
// lives in SectionCustomizer.tsx.
export type { SectionConfig }

// Every page in the app. The id is what saved layouts and goToSection use, so
// renaming one is a migration; the label is what people see. Which place a
// page sits in is ALL_HOME_BAR_GROUPS in DashboardClient.
export const DEFAULT_SECTIONS: SectionConfig[] = [
  // Section id stays 'brief': it's referenced by saved layouts, the
  // 'week-review'/'brief-calendar' scroll anchors, and every goToSection call.
  { id: 'brief',    label: 'Today',    hidden: false },
  // Me.
  { id: 'tasks',    label: 'Tasks',    hidden: false },
  { id: 'habits',   label: 'Habits',   hidden: false },
  { id: 'notes',    label: 'Notes',    hidden: false },
  { id: 'money',    label: 'Money',    hidden: false },
  { id: 'checkins', label: 'Check-ins', hidden: false },
  { id: 'mail',     label: 'Inbox',    hidden: false },
  { id: 'vault',    label: 'Passwords', hidden: false },
  { id: 'settings', label: 'Settings', hidden: false },
  { id: 'village',  label: 'Village',  hidden: false },
  // Home.
  { id: 'home',     label: 'Home',     hidden: false },
  { id: 'housecal', label: 'Calendar', hidden: false },
  { id: 'upkeep',   label: 'Chores',   hidden: false },
  { id: 'kitchen',  label: 'Kitchen',  hidden: false },
  { id: 'smarthome', label: 'Smart Home', hidden: false },
  { id: 'reference', label: 'Collections', hidden: false },
  // Places.
  { id: 'places',   label: 'Places',   hidden: false },
  { id: 'places-trips', label: 'Places: Trips', hidden: false },
  { id: 'places-nearby', label: 'Places: Nearby', hidden: false },
]

export interface ArrangeGroup { id: string; label: string; members: string[] }

interface Props {
  open: boolean
  sections: SectionConfig[]
  arrange: Arrangement
  /** The bar's places with their pages, in default order. */
  groups: ArrangeGroup[]
  pageLabel: (id: string) => string
  /** Off on the shared screen, which always opens on the Village. */
  canPickStart?: boolean
  onChange: (patch: { sections?: SectionConfig[]; arrange?: Arrangement }) => void
  onClose: () => void
}

const heading: React.CSSProperties = { fontSize: '0.72rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', margin: '0.9rem 0 0.15rem' }

function Row({ label, hint, hidden, onUp, onDown, onToggle }: {
  label: string; hint?: string; hidden?: boolean
  onUp?: () => void; onDown?: () => void; onToggle?: () => void
}) {
  const arrow = (dir: 'up' | 'down', run?: () => void) => (
    <button onClick={run} disabled={!run} aria-label={`Move ${label} ${dir}`} className="press" style={{
      width: 34, height: 40, background: 'none', border: 'none', borderRadius: 8, color: 'var(--text)',
      cursor: run ? 'pointer' : 'default', opacity: run ? 0.75 : 0.2, fontSize: '0.7rem',
    }}>{dir === 'up' ? '▲' : '▼'}</button>
  )
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '0.25rem', minHeight: 48, padding: '0.2rem 0.35rem 0.2rem 0.7rem',
      borderRadius: 10, border: '1px solid var(--border)', background: hidden ? 'transparent' : 'var(--hover-bg)',
    }}>
      <div style={{ flex: 1, minWidth: 0, opacity: hidden ? 0.45 : 1 }}>
        <div style={{ fontSize: '0.86rem', color: 'var(--text)' }}>{label}</div>
        {hint && <div style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>{hint}</div>}
      </div>
      {arrow('up', onUp)}
      {arrow('down', onDown)}
      {onToggle ? (
        <button onClick={onToggle} aria-pressed={!hidden} aria-label={`${hidden ? 'Show' : 'Hide'} ${label}`} className="press" style={{
          width: 40, height: 40, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', opacity: hidden ? 0.45 : 1,
        }}><Icon name={hidden ? 'eyeOff' : 'eye'} size={16} /></button>
      ) : <span style={{ width: 40 }} />}
    </div>
  )
}

export default function CustomizePanel({ open, sections, arrange, groups, pageLabel, canPickStart = true, onChange, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState<'pages' | 'today'>('pages')
  // Portalled to <body> so no transformed ancestor can trap position:fixed.
  const [mounted, setMounted] = useState(false)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time "in the browser" flag for the portal
  useEffect(() => { setMounted(true) }, [])
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [open, onClose])
  if (!mounted) return null

  const isHidden = (id: string) => sections.find(s => s.id === id)?.hidden ?? false
  const toggle = (id: string) => onChange({ sections: sections.map(s => (s.id === id ? { ...s, hidden: !s.hidden } : s)) })

  const bar = orderBy(groups, arrange.bar, g => g.id)
  const barIds = bar.map(g => g.id)
  const moveBar = (id: string, dir: -1 | 1) => onChange({ arrange: { ...arrange, bar: moveId(barIds, id, dir) } })

  const today = orderBy(TODAY_ITEMS, arrange.today, i => i.id)
  const todayIds = today.map(i => i.id)
  const moveToday = (id: string, dir: -1 | 1) => onChange({ arrange: { ...arrange, today: moveId(todayIds, id, dir) } })
  const todayHidden = new Set(arrange.todayHidden ?? [])
  const toggleToday = (id: string) => onChange({ arrange: { ...arrange, todayHidden: todayHidden.has(id) ? [...todayHidden].filter(x => x !== id) : [...todayHidden, id] } })

  return createPortal(
    <>
      <div style={{ position: 'fixed', inset: 0, background: 'var(--scrim)', zIndex: 199, opacity: open ? 1 : 0, pointerEvents: open ? 'auto' : 'none', transition: 'opacity 0.2s' }} />
      <div ref={ref} role="dialog" aria-label="Arrange your app" inert={!open} style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(360px, 100vw)', zIndex: 200,
        background: 'var(--surface)', borderLeft: '1px solid var(--border)', overflowY: 'auto',
        padding: '1.1rem 1rem calc(1.5rem + env(safe-area-inset-bottom))',
        transform: open ? 'translateX(0)' : 'translateX(100%)', transition: 'transform 0.25s cubic-bezier(.4,0,.2,1)',
        display: 'flex', flexDirection: 'column', gap: '0.35rem',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', color: 'var(--text)' }}>Arrange your app</div>
          <IconButton label="Close" onClick={onClose} size={16}>✕</IconButton>
        </div>
        <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginBottom: '0.3rem' }}>Move things with the arrows, hide them with the eye. Saved as you go.</div>

        <div role="tablist" style={{ display: 'flex', gap: '0.2rem', padding: '0.2rem', background: 'var(--surface2)', borderRadius: 12 }}>
          {([['pages', 'Pages'], ['today', 'Today']] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="press" style={{
              flex: 1, minHeight: 38, borderRadius: 9, border: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '0.84rem',
              background: tab === id ? 'var(--surface)' : 'transparent', color: tab === id ? 'var(--text)' : 'var(--muted)',
            }}>{label}</button>
          ))}
        </div>

        {tab === 'pages' ? (
          <>
            {canPickStart && <label style={{ ...heading, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
              Open the app on
              <select value={arrange.start ?? 'today'} onChange={e => onChange({ arrange: { ...arrange, start: e.target.value } })} style={{
                minHeight: 38, padding: '0 0.5rem', borderRadius: 9, border: '1px solid var(--border)',
                background: 'var(--surface2)', color: 'var(--text)', fontFamily: 'var(--font-body)', fontSize: '0.84rem', textTransform: 'none', letterSpacing: 0,
              }}>
                {bar.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
              </select>
            </label>}

            <div style={heading}>Bottom bar</div>
            {bar.map((g, i) => {
              // A place with one page hides here; places with several hide page by page below.
              const only = g.members.length === 1 ? g.members[0] : null
              return <Row key={g.id} label={g.label} hidden={only ? isHidden(only) : false}
                onUp={i > 0 ? () => moveBar(g.id, -1) : undefined}
                onDown={i < bar.length - 1 ? () => moveBar(g.id, 1) : undefined}
                onToggle={only ? () => toggle(only) : undefined} />
            })}

            {bar.filter(g => g.members.length > 1).map(g => {
              const pages = orderBy(g.members.filter(m => m !== 'me'), arrange.pages?.[g.id], m => m)
              const move = (id: string, dir: -1 | 1) => onChange({ arrange: { ...arrange, pages: { ...arrange.pages, [g.id]: moveId(pages, id, dir) } } })
              return (
                <div key={g.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <div style={heading}>Inside {g.label}</div>
                  {pages.map((id, i) => <Row key={id} label={pageLabel(id)} hidden={isHidden(id)}
                    onUp={i > 0 ? () => move(id, -1) : undefined}
                    onDown={i < pages.length - 1 ? () => move(id, 1) : undefined}
                    onToggle={() => toggle(id)} />)}
                </div>
              )
            })}
          </>
        ) : (
          <>
            <div style={heading}>Today, top to bottom</div>
            {today.map((item, i) => <Row key={item.id} label={item.label} hint={item.hint} hidden={!item.fixed && todayHidden.has(item.id)}
              onUp={i > 0 ? () => moveToday(item.id, -1) : undefined}
              onDown={i < today.length - 1 ? () => moveToday(item.id, 1) : undefined}
              onToggle={item.fixed ? undefined : () => toggleToday(item.id)} />)}
          </>
        )}

        <button onClick={() => onChange({ sections: DEFAULT_SECTIONS, arrange: {} })} className="press" style={{
          marginTop: '1rem', minHeight: 44, borderRadius: 10, cursor: 'pointer', border: '1px solid var(--border)',
          background: 'transparent', color: 'var(--muted)', fontFamily: 'var(--font-body)', fontSize: '0.8rem',
        }}>Reset to default</button>
      </div>
    </>,
    document.body,
  )
}
