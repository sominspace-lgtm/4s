'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { format, parseISO, differenceInCalendarDays, addDays } from 'date-fns'
import { saveFailed } from '@/lib/ui/saveError'

export type ScheduleType = 'daily' | 'interval' | 'weekly'

export interface Habit {
  id: string
  name: string
  category: string | null
  schedule_type: ScheduleType
  interval_days: number | null
  days_of_week: number[] | null
  paused: boolean
  /** 'avoid' (2026-10-27): something to stay away from. Its rows in
   *  habit_completions are slips, not wins. Missing on databases from
   *  before the column, which means 'build'. */
  kind?: 'build' | 'avoid'
  /** Already returned by the select('*') below; typed so the Village can tell
   *  a genuinely new plant from one that merely grew. */
  created_at: string
}

const DOW_LABEL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function scheduleSummary(habit: Habit): string {
  if (habit.paused) return 'Paused'
  if (habit.schedule_type === 'daily') return 'Every day'
  if (habit.schedule_type === 'weekly') {
    const days = habit.days_of_week ?? []
    if (days.length === 0) return 'Weekly'
    if (days.length === 1) return `Weekly · ${DOW_LABEL[days[0]]}`
    return days.slice().sort().map(d => DOW_LABEL[d]).join('/')
  }
  const n = habit.interval_days ?? 1
  if (n === 1) return 'Every day'
  if (n === 2) return 'Every other day'
  if (n === 7) return 'Every week'
  if (n === 14) return 'Every 2 weeks'
  return `Every ${n} days`
}

// Is this habit due on `dateStr` (yyyy-MM-dd), given its completion history?
export function isDueOn(habit: Habit, dateStr: string, completions: string[]): boolean {
  if (habit.paused) return false
  if (habit.schedule_type === 'daily') return true
  if (habit.schedule_type === 'weekly') {
    const dow = parseISO(dateStr).getDay()
    return (habit.days_of_week ?? []).includes(dow)
  }
  // interval: due if never completed, or if enough days have passed since
  // the most recent completion before (or on) this date.
  const n = habit.interval_days ?? 1
  const priorCompletions = completions.filter(d => d <= dateStr).sort()
  const last = priorCompletions[priorCompletions.length - 1]
  if (!last) return true
  return differenceInCalendarDays(parseISO(dateStr), parseISO(last)) >= n
}

export function nextDueDate(habit: Habit, completions: string[]): string | null {
  if (habit.paused) return null
  const today = format(new Date(), 'yyyy-MM-dd')
  for (let i = 0; i < 21; i++) {
    const d = format(addDays(new Date(), i), 'yyyy-MM-dd')
    if (isDueOn(habit, d, completions)) return d
  }
  return today
}

export function useHabits() {
  const [habits, setHabits] = useState<Habit[]>([])
  const [completions, setCompletions] = useState<Record<string, string[]>>({})
  // Things to avoid live apart from habits (2026-10-27), so every place that
  // counts habit wins (Today, the village, Somi) never counts a slip.
  const [avoids, setAvoids] = useState<Habit[]>([])
  const [slips, setSlips] = useState<Record<string, string[]>>({})
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  const fetch = useCallback(async () => {
    setLoading(true)
    const [{ data: h }, { data: c }] = await Promise.all([
      supabase.from('habits').select('*').order('created_at'),
      supabase.from('habit_completions').select('habit_id, completed_date'),
    ])
    const avoidIds = new Set((h ?? []).filter((x: Habit) => x.kind === 'avoid').map((x: Habit) => x.id))
    if (h) {
      setHabits(h.filter((x: Habit) => x.kind !== 'avoid'))
      setAvoids(h.filter((x: Habit) => x.kind === 'avoid'))
    }
    setLoading(false)
    if (c) {
      const map: Record<string, string[]> = {}
      const slipMap: Record<string, string[]> = {}
      c.forEach(({ habit_id, completed_date }) => {
        const m = avoidIds.has(habit_id) ? slipMap : map
        if (!m[habit_id]) m[habit_id] = []
        m[habit_id].push(completed_date)
      })
      setCompletions(map)
      setSlips(slipMap)
    }
  }, [supabase])

  useEffect(() => { fetch() }, [fetch])

  // See useWorkItems.ts for why this exists — this hook is called
  // independently in several places (Habits section, Brief summary card),
  // so a mutation in one instance needs to tell the others to reload.
  useEffect(() => {
    function onChanged() { fetch() }
    window.addEventListener('4s:habits-changed', onChanged)
    return () => window.removeEventListener('4s:habits-changed', onChanged)
  }, [fetch])

  async function toggleDay(habitId: string, dateStr: string) {
    // A slip on something you avoid is stored the same way, in its own map.
    const isAvoid = avoids.some(a => a.id === habitId)
    const setMap = isAvoid ? setSlips : setCompletions
    const dates = (isAvoid ? slips : completions)[habitId] || []
    const done = dates.includes(dateStr)

    if (done) {
      const { error } = await supabase.from('habit_completions')
        .delete()
        .eq('habit_id', habitId)
        .eq('completed_date', dateStr)
      if (error) {
        saveFailed(error, 'untick that habit')
        return { error }
      }
      setMap(prev => ({ ...prev, [habitId]: (prev[habitId] ?? []).filter(d => d !== dateStr) }))
    } else {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return { error: new Error('Not signed in') }
      const { error } = await supabase.from('habit_completions').insert({ habit_id: habitId, completed_date: dateStr, user_id: user.id })
      if (error) {
        saveFailed(error, 'tick that habit')
        return { error }
      }
      setMap(prev => ({ ...prev, [habitId]: [...(prev[habitId] || []), dateStr] }))
    }
    window.dispatchEvent(new CustomEvent('4s:habits-changed'))
    return { error: null }
  }

  interface ScheduleInput {
    schedule_type?: ScheduleType
    interval_days?: number | null
    days_of_week?: number[] | null
  }

  async function addHabit(name: string, category: string, schedule?: ScheduleInput, kind: 'build' | 'avoid' = 'build') {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: new Error('Not signed in') }
    const { data, error } = await supabase.from('habits').insert({
      name, category: category || null, user_id: user.id,
      schedule_type: schedule?.schedule_type ?? 'daily',
      interval_days: schedule?.interval_days ?? null,
      days_of_week: schedule?.days_of_week ?? null,
      // Only sent for an avoid, so adding a normal habit still works on a
      // database without the column.
      ...(kind === 'avoid' ? { kind } : {}),
    }).select().single()
    if (error) return { error: /kind/.test(error.message) ? new Error('Things to avoid need the new database step. Run the SQL, then try again.') : error }
    if (kind === 'avoid') setAvoids(prev => [...prev, data])
    else setHabits(prev => [...prev, data])
    window.dispatchEvent(new CustomEvent('4s:habits-changed'))
    return { error: null }
  }

  async function updateSchedule(id: string, schedule: ScheduleInput) {
    const { error } = await supabase.from('habits').update(schedule).eq('id', id)
    if (saveFailed(error, 'save that schedule')) return { error }
    setHabits(prev => prev.map(h => h.id === id ? { ...h, ...schedule } as Habit : h))
    window.dispatchEvent(new CustomEvent('4s:habits-changed'))
    return { error: null }
  }

  async function togglePaused(id: string) {
    const habit = habits.find(h => h.id === id)
    if (!habit) return { error: null }
    const paused = !habit.paused
    const { error } = await supabase.from('habits').update({ paused }).eq('id', id)
    if (saveFailed(error, 'pause that habit')) return { error }
    setHabits(prev => prev.map(h => h.id === id ? { ...h, paused } : h))
    window.dispatchEvent(new CustomEvent('4s:habits-changed'))
    return { error: null }
  }

  async function deleteHabit(id: string) {
    const { error } = await supabase.from('habits').delete().eq('id', id)
    if (saveFailed(error, 'delete that habit')) return { error }
    setHabits(prev => prev.filter(h => h.id !== id))
    setAvoids(prev => prev.filter(h => h.id !== id))
    setCompletions(prev => { const n = { ...prev }; delete n[id]; return n })
    setSlips(prev => { const n = { ...prev }; delete n[id]; return n })
    window.dispatchEvent(new CustomEvent('4s:habits-changed'))
    return { error: null }
  }

  return { habits, completions, avoids, slips, loading, toggleDay, addHabit, updateSchedule, togglePaused, deleteHabit }
}
