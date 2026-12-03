// How one person has arranged the app (2026-12-03): the order of the bottom
// bar, of the pages inside each place, of Today's blocks, and which place the
// app opens on. Lives in user_prefs.layout.arrange. Only what has actually
// been changed is stored, so anyone who never touches it keeps the defaults.

export interface Arrangement {
  /** Bottom bar group ids, in order. */
  bar?: string[]
  /** Page order inside a place, keyed by group id (home / me / places). */
  pages?: Record<string, string[]>
  /** Bar group the app opens on, on a personal device. */
  start?: string
  /** Today's blocks in order, including the 'more' line. */
  today?: string[]
  todayHidden?: string[]
}

/**
 * Items in the saved order. Anything the saved order doesn't mention (a page
 * added since) lands after its default neighbour, and saved ids that no
 * longer exist are ignored.
 */
export function orderBy<T>(items: T[], saved: string[] | undefined, id: (item: T) => string): T[] {
  if (!saved?.length) return items
  const byId = new Map(items.map(i => [id(i), i]))
  const out: T[] = []
  for (const s of saved) {
    const item = byId.get(s)
    if (item !== undefined && !out.includes(item)) out.push(item)
  }
  items.forEach((item, i) => {
    if (out.includes(item)) return
    const before = items.slice(0, i).reverse().find(p => out.includes(p))
    out.splice(before === undefined ? 0 : out.indexOf(before) + 1, 0, item)
  })
  return out
}

/** Move one id up or down. Returns the same list when it can't move. */
export function moveId(ids: string[], id: string, dir: -1 | 1): string[] {
  const i = ids.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= ids.length) return ids
  const out = [...ids]
  ;[out[i], out[j]] = [out[j], out[i]]
  return out
}

export const TODAY_MORE = 'more'

export const TODAY_ITEMS: { id: string; label: string; hint?: string; fixed?: boolean }[] = [
  { id: 'next',      label: 'Add and Up next',  hint: 'Quick add, what is due, tonight’s dinner', fixed: true },
  { id: 'plan',      label: 'Plan the week',    hint: 'Shows on Sundays' },
  { id: 'smarthome', label: 'Smart home' },
  { id: 'good',      label: 'Good because' },
  { id: 'checkin',   label: 'Weekly check-in' },
  { id: TODAY_MORE,  label: '“More on Today” line', hint: 'Everything below it stays tucked away', fixed: true },
  { id: 'focus',     label: 'Things to look at' },
  { id: 'routine',   label: 'Routine' },
  { id: 'thread',    label: 'The day in order' },
  { id: 'calendar',  label: 'Calendar' },
  { id: 'week',      label: 'Week review' },
]

/** Today's blocks split into what shows straight away and what sits under More. */
export function todayLayout(arrange: Arrangement): { top: string[]; more: string[] } {
  const ids = orderBy(TODAY_ITEMS.map(i => i.id), arrange.today, i => i)
  const hidden = new Set((arrange.todayHidden ?? []).filter(id => !TODAY_ITEMS.find(i => i.id === id)?.fixed))
  const line = ids.indexOf(TODAY_MORE)
  return {
    top: ids.slice(0, line).filter(id => !hidden.has(id)),
    more: ids.slice(line + 1).filter(id => !hidden.has(id)),
  }
}

/** The page the app should open on. `groups` are the bar's places with default page order. */
export function startPage(arrange: Arrangement, groups: { id: string; members: string[] }[]): string {
  const g = groups.find(x => x.id === arrange.start)
  if (!g) return 'brief'
  // Me opens on its grid; other places open on whichever page is first.
  if (g.id === 'me') return 'me'
  return orderBy(g.members, arrange.pages?.[g.id], m => m)[0] ?? 'brief'
}
