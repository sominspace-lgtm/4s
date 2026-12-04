// Sample data for the dev preview: open /ui-preview?mock=1 to see the daily
// screens with realistic rows. ?mock=1&fail=1 makes every write fail, to see
// the error messages. Dev only (the page 404s in production).

import { createClient } from '@/lib/supabase/client'

const d = (n: number) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10) }

const base = { user_id: 'u1' }
const DATA: Record<string, unknown[]> = {
  work_items: [
    { ...base, id: 't1', title: 'Renew car registration before the end of the month and email the receipt', status: 'todo', due_date: d(-3), energy: 'deep', domain: null, notes: null, recur_days: null, created_at: d(-9), space_id: null },
    { ...base, id: 't2', title: 'Call the vet', status: 'todo', due_date: d(0), energy: 'light', domain: null, notes: 'Ask about food', recur_days: null, created_at: d(-2), space_id: null },
    { ...base, id: 't3', title: 'Book flights', status: 'in-progress', due_date: d(5), energy: 'medium', domain: null, notes: null, recur_days: 30, created_at: d(-2), space_id: null },
  ],
  habits: [
    { ...base, id: 'h1', name: 'Drink water in the morning', category: 'health', schedule_type: 'daily', interval_days: null, days_of_week: null, paused: false, kind: 'build', created_at: d(-40) },
    { ...base, id: 'h2', name: 'Stretch', category: 'health', schedule_type: 'daily', interval_days: null, days_of_week: null, paused: false, kind: 'build', created_at: d(-40) },
  ],
  habit_completions: [{ ...base, habit_id: 'h1', completed_date: d(-1) }, { ...base, habit_id: 'h1', completed_date: d(-2) }],
  shared_spaces: [{ id: 's1', name: 'Our home', owner_id: 'u1', created_at: d(-90) }],
  shared_space_members: [{ id: 'm1', space_id: 's1', member_id: 'u2', member_email: 'partner@example.test', status: 'accepted', invited_by: 'u1', role: 'owner' }],
  household_chores: [
    { ...base, id: 'c1', space_id: 's1', name: 'Take out recycling and flatten the cardboard boxes', cadence_days: 7, last_done_at: d(-12), last_done_by: 'u1', folder: null, created_at: d(-90) },
    { ...base, id: 'c2', space_id: 's1', name: 'Water plants', cadence_days: 3, last_done_at: d(-3), last_done_by: 'u2', folder: 'Living room', created_at: d(-90) },
  ],
  household_routines: [{ ...base, id: 'r1', space_id: 's1', kind: 'routine', name: 'Somi care', cadence_days: 1, items: [{ id: 'i1', label: 'Feed', done: false }, { id: 'i2', label: 'Clean litter', done: false }], last_done_at: null, last_done_by: null, done_days: [], created_at: d(-30) }],
}

export function installMock() {
  if (typeof window === 'undefined' || process.env.NODE_ENV === 'production') return
  const q = new URLSearchParams(window.location.search)
  if (!q.has('mock')) return
  const fail = q.has('fail')
  const real = window.fetch.bind(window)
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  window.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    if (url.includes('/rest/v1/')) {
      if (method === 'GET' || method === 'HEAD') return json(DATA[url.split('/rest/v1/')[1].split('?')[0]] ?? [])
      return fail ? json({ message: 'test failure' }, 500) : json([])
    }
    // Nothing else from the preview reaches the real database.
    if (url.includes('.supabase.co')) return json({})
    return real(input, init)
  }
  // The screens ask who is signed in. The browser client is one shared
  // instance, so answering here covers all of them without any session.
  const auth = createClient().auth
  auth.getUser = (async () => ({ data: { user: { id: 'u1', email: 'a@example.test' } }, error: null })) as unknown as typeof auth.getUser
}
