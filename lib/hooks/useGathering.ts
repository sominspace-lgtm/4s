'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useSharedSpaces } from '@/lib/hooks/useSharedSpaces'
import type { SomiInfo } from '@/lib/village/somi'

export type PetInfo = SomiInfo

/** One line on the guest-facing menu. `note` holds "veg" / "has nuts". */
export interface MenuItem { id: string; name: string; note: string }

/** One beat of the evening. `time` is free text ("7:00", "later"). */
export interface AgendaItem { id: string; time: string; label: string; done: boolean }

// Guest Mode (2026-08-29, "SS VILLAGE — GUEST MODE"). One row in `gatherings`
// with active=true, per shared space, IS "the village is open to guests".
// Guests never hold a Supabase session — their writes come through
// /api/g/[token] with the admin client, and land in `guest_contributions`.
// The household side (this hook) reads/writes with the browser client; the
// RLS `_space` policies let any accepted member do so.
//
// Modeled on useSharedVillageLayout: same space-resolution rule, a realtime
// channel per space, and every write is awaited (the round-69 lazy-builder
// bug — `void supabase.from().insert()` silently never fires).

export interface PrepItem { id: string; text: string; done: boolean }

export interface Gathering {
  id: string
  space_id: string
  title: string
  token: string
  music_url: string | null
  photo_album_url: string | null
  active: boolean
  /** 'prep' = hosts getting ready (calm scene, prep checklist on the wall);
   *  'live' = doors open (welcome QR, warm scene). */
  phase: 'prep' | 'live'
  starts_at: string | null
  prep: PrepItem[]
  started_at: string
  closes_at: string | null
  /** What's on the menu, shown to guests once the doors open. */
  menu: MenuItem[]
  /** The evening's plan ("7:00 · Dinner"). Feeds the wall's what's-on strip. */
  agenda: AgendaItem[]
  /** A guest message the hosts pinned to the wall, or null. */
  pinned_contribution_id: string | null
  /** One short line the hosts pinned to the info board for the night
   *  ("cake in 10", "we're in the backyard"). Cleared when the party ends. */
  pinned_note: string | null
}

const DEFAULT_PREP: Omit<PrepItem, 'id'>[] = [
  { text: 'Tidy the main rooms', done: false },
  { text: 'Set the table', done: false },
  { text: 'Start the playlist', done: false },
  { text: 'Make the photo album', done: false },
  { text: 'Chill the drinks', done: false },
]

export interface GuestInfo {
  /** Guests may add songs to the hosts' Spotify queue while hosting (2026-11-18). On unless false. */
  songQueue?: boolean
  wifiName?: string
  wifiPassword?: string
  /** Free text: bathroom, help yourself to drinks, house rules, etc. */
  notes?: string
  /** The guest page (2026-10-27): its welcome line, "Bathroom: down the
   *  hall" lines, and house rules, one per line. */
  welcome?: string
  places?: string
  rules?: string
}

export interface GatheringMemory {
  id: string
  space_id: string
  gathering_id: string | null
  title: string
  happened_on: string
  /** Unguessable id for the public /keepsake/<token> page. */
  token: string | null
  /** Optional grouping label, e.g. "Sunday dinners". */
  series: string | null
  summary: {
    guests?: string[]
    songs?: string[]
    messages?: { name: string | null; text: string }[]
    fromPlaces?: string[]
    photoAlbumUrl?: string | null
    photoCount?: number
  }
  status: 'visible' | 'hidden'
  created_at: string
}

export interface GuestContribution {
  id: string
  gathering_id: string
  space_id: string
  kind: 'photo' | 'thank_you' | 'guestbook' | 'note' | 'song' | 'from' | 'fridge' | 'wish'
  guest_name: string | null
  body: string | null
  media_path: string | null
  meta: Record<string, unknown>
  upvotes: number
  status: 'visible' | 'hidden'
  created_at: string
}

function makeToken(): string {
  const bytes = new Uint8Array(18)
  crypto.getRandomValues(bytes)
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export interface UseGathering {
  /** null = Guest Mode is off (or no shared space / migration not run). */
  gathering: Gathering | null
  contributions: GuestContribution[]
  /** "Tonight at the Village" keepsakes from gatherings that have ended. */
  memories: GatheringMemory[]
  ready: boolean
  startGathering: (title: string, opts?: { startsAt?: string | null }) => Promise<void>
  /** Flip a scheduled ('prep') gathering to 'live'. */
  openDoors: () => Promise<void>
  /** Replace the getting-started checklist (shown as a one-time popup now,
   *  not a separate scene phase — see GatheringChecklistPopup). */
  updatePrep: (items: PrepItem[]) => Promise<void>
  /** Ends the gathering AND writes a keepsake snapshot. Returns the memory
   *  so the host can open it straight into an editor. */
  closeGathering: () => Promise<GatheringMemory | null>
  setMusicUrl: (url: string) => Promise<void>
  setPhotoAlbumUrl: (url: string) => Promise<void>
  setMenu: (items: MenuItem[]) => Promise<void>
  setAgenda: (items: AgendaItem[]) => Promise<void>
  /** Pin a guest message to the wall, or pass null to clear it. */
  setPinnedContribution: (id: string | null) => Promise<void>
  /** One short line the hosts pin to the info board for the night. */
  setPinnedNote: (text: string) => Promise<void>
  moderate: (id: string, status: 'visible' | 'hidden') => Promise<void>
  removeContribution: (id: string) => Promise<void>
  updateMemory: (id: string, patch: Partial<Pick<GatheringMemory, 'title' | 'summary' | 'status' | 'series'>>) => Promise<void>
  deleteMemory: (id: string) => Promise<void>
  /** Set-once info shown to guests in the portal (wifi, house notes). */
  guestInfo: GuestInfo
  setGuestInfo: (info: GuestInfo) => Promise<void>
  /** Somi's card (age / snack / tricks). Space-level, persists across gatherings. */
  petInfo: PetInfo
  setPetInfo: (info: PetInfo) => Promise<void>
  /** One line a partner left the other, shown on the notice board in home
   *  view only (never to guests). Space-level. */
  boardNote: string
  setBoardNote: (text: string) => Promise<void>
  /** Who wrote the note, when, and when the other one saw it (2026-10-23). */
  boardNoteBy: string | null
  boardNoteSeenAt: string | null
  /** Marks the other person's note as seen. */
  seeBoardNote: () => Promise<void>
}

export function useGathering(userId: string): UseGathering {
  const supabase = createClient()
  // The note, who wrote it and whether it has been seen. The seen columns are
  // newer (board_note_seen.sql), so a missing one falls back to the old read.
  async function loadBoard(sid: string) {
    const full = await supabase.from('shared_spaces').select('board_note, board_note_by, board_note_seen_at').eq('id', sid).maybeSingle()
    const row = (full.error
      ? (await supabase.from('shared_spaces').select('board_note, board_note_by').eq('id', sid).maybeSingle()).data
      : full.data) as { board_note?: string | null; board_note_by?: string | null; board_note_seen_at?: string | null } | null
    setBoardNoteState(row?.board_note ?? '')
    setBoardNoteBy(row?.board_note_by ?? null)
    setBoardNoteSeenAt(row?.board_note_seen_at ?? null)
  }
  const { spaces, members } = useSharedSpaces(userId)
  const spaceId = spaces.find(s => members.some(m => m.space_id === s.id && m.status === 'accepted'))?.id ?? null

  const [gathering, setGathering] = useState<Gathering | null>(null)
  const [contributions, setContributions] = useState<GuestContribution[]>([])
  const [memories, setMemories] = useState<GatheringMemory[]>([])
  const [guestInfo, setGuestInfoState] = useState<GuestInfo>({})
  const [petInfo, setPetInfoState] = useState<PetInfo>({})
  const [boardNote, setBoardNoteState] = useState('')
  const [boardNoteBy, setBoardNoteBy] = useState<string | null>(null)
  const [boardNoteSeenAt, setBoardNoteSeenAt] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const contribRef = useRef<GuestContribution[]>([])
  contribRef.current = contributions
  const spaceRef = useRef<string | null>(null)
  const gatheringRef = useRef<Gathering | null>(null)
  gatheringRef.current = gathering

  const loadContributions = useCallback(async (gatheringId: string) => {
    const { data } = await supabase
      .from('guest_contributions')
      .select('*')
      .eq('gathering_id', gatheringId)
      .order('created_at', { ascending: true })
    setContributions((data as GuestContribution[] | null) ?? [])
  }, [supabase])

  useEffect(() => {
    spaceRef.current = spaceId
    if (!spaceId) { setGathering(null); setContributions([]); setMemories([]); setPetInfoState({}); setReady(true); return }
    let alive = true

    ;(async () => {
      const { data, error } = await supabase
        .from('gatherings')
        .select('*')
        .eq('space_id', spaceId)
        .eq('active', true)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (!alive) return
      if (error) { setGathering(null); setReady(true); return } // migration not run
      const g = (data as Gathering | null) ?? null
      setGathering(g)
      if (g) await loadContributions(g.id)
      const { data: mem } = await supabase
        .from('gathering_memories')
        .select('*')
        .eq('space_id', spaceId)
        .order('happened_on', { ascending: false })
      if (alive) setMemories((mem as GatheringMemory[] | null) ?? [])
      const { data: sp } = await supabase.from('shared_spaces').select('guest_info, pet_info').eq('id', spaceId).maybeSingle()
      if (alive) {
        const row = sp as { guest_info?: GuestInfo; pet_info?: PetInfo } | null
        setGuestInfoState((row?.guest_info as GuestInfo | undefined) ?? {})
        setPetInfoState((row?.pet_info as PetInfo | undefined) ?? {})
      }
      // Separate read — a missing board_note column (migration not run yet)
      // must not take guest_info / pet_info down with it.
      if (alive) await loadBoard(spaceId)
      setReady(true)
    })()

    const ch = supabase
      .channel(`gatherings:${spaceId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'gatherings', filter: `space_id=eq.${spaceId}` },
        payload => {
          if (!alive) return
          const row = (payload.new as Gathering | null)
          if (row && row.active) { setGathering(row); void loadContributions(row.id) }
          else setGathering(prev => (prev && row && prev.id === row.id ? null : prev))
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'guest_contributions', filter: `space_id=eq.${spaceId}` },
        payload => {
          if (!alive) return
          const g = gatheringRef.current
          if (!g) return
          const row = payload.new as GuestContribution | null
          const old = payload.old as { id?: string } | null
          if (payload.eventType === 'DELETE') {
            setContributions(prev => prev.filter(c => c.id !== old?.id))
            // The DB nulls a matching pinned_contribution_id via the FK, but
            // the in-memory gathering row won't refresh until the next
            // `gatherings` event — clear it locally so the wall strip drops it.
            setGathering(prev => (prev && prev.pinned_contribution_id === old?.id ? { ...prev, pinned_contribution_id: null } : prev))
            return
          }
          if (!row || row.gathering_id !== g.id) return
          setContributions(prev => {
            const rest = prev.filter(c => c.id !== row.id)
            return [...rest, row].sort((a, b) => a.created_at.localeCompare(b.created_at))
          })
          // A guest showed up while we were still in prep — the doors are
          // effectively open, so flip the wall over to welcome mode.
          if (g.phase === 'prep') {
            setGathering(prev => (prev ? { ...prev, phase: 'live' } : prev))
            // .then() is what sends it: a query builder does nothing until awaited.
            supabase.from('gatherings').update({ phase: 'live' }).eq('id', g.id)
              .then(({ error }) => { if (error) console.error('[4s] could not open the doors:', error.message) })
          }
        },
      )
      .subscribe()

    return () => { alive = false; supabase.removeChannel(ch) }
  }, [supabase, spaceId, loadContributions])

  // Start hosting now, OR schedule it (2026-09-08, "Expecting guests"). A
  // future `startsAt` opens the gathering in `phase: 'prep'` — the village
  // stays its calm self, the wall shows a countdown, and the hosts can
  // fill in the menu / agenda / checklist ahead of time. It flips to
  // 'live' at the scheduled time (openDoors, on a client timer in
  // Village.tsx), when a host taps "open the doors", or when a guest
  // shows up early (the realtime handler above).
  const startGathering = useCallback(async (title: string, opts?: { startsAt?: string | null }) => {
    const sid = spaceRef.current
    if (!sid) return
    const scheduled = !!opts?.startsAt && new Date(opts.startsAt).getTime() > Date.now()
    const { data, error } = await supabase
      .from('gatherings')
      .insert({
        space_id: sid, created_by: userId, title: title.trim() || 'Our gathering', token: makeToken(),
        phase: scheduled ? 'prep' : 'live', starts_at: opts?.startsAt ?? null,
        prep: DEFAULT_PREP.map(p => ({ ...p, id: crypto.randomUUID() })),
      })
      .select('*')
      .single()
    if (error) { console.error('[4s] startGathering failed:', error.message); return }
    setGathering(data as Gathering)
    setContributions([])
  }, [supabase, userId])

  // Flip a scheduled gathering to live — the scheduled time arrived, a
  // host tapped "open the doors", or a guest turned up early.
  const openDoors = useCallback(async () => {
    const g = gatheringRef.current
    if (!g || g.phase === 'live') return
    setGathering(prev => (prev ? { ...prev, phase: 'live' } : prev))
    const { error } = await supabase.from('gatherings').update({ phase: 'live' }).eq('id', g.id)
    if (error) console.error('[4s] openDoors failed:', error.message)
  }, [supabase])

  const updatePrep = useCallback(async (items: PrepItem[]) => {
    const g = gatheringRef.current
    if (!g) return
    setGathering(prev => (prev ? { ...prev, prep: items } : prev))
    const { error } = await supabase.from('gatherings').update({ prep: items }).eq('id', g.id)
    if (error) console.error('[4s] updatePrep failed:', error.message)
  }, [supabase])

  const closeGathering = useCallback(async (): Promise<GatheringMemory | null> => {
    const g = gatheringRef.current
    if (!g) return null
    const cs = contribRef.current.filter(c => c.status === 'visible')
    const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])]
    const summary: GatheringMemory['summary'] = {
      guests: uniq(cs.map(c => c.guest_name)),
      songs: uniq(cs.filter(c => c.kind === 'song').map(c => (c.meta.title as string) || c.body || '')),
      messages: cs
        .filter(c => (c.kind === 'thank_you' || c.kind === 'guestbook' || c.kind === 'note') && c.body)
        .slice(0, 12)
        .map(c => ({ name: c.guest_name, text: c.body as string })),
      fromPlaces: uniq(cs.filter(c => c.kind === 'from').map(c => (c.meta.place as string) || c.body || '')),
      photoAlbumUrl: g.photo_album_url,
      photoCount: cs.filter(c => c.kind === 'photo').length,
    }
    const { error } = await supabase.from('gatherings').update({ active: false, closes_at: new Date().toISOString() }).eq('id', g.id)
    if (error) { console.error('[4s] closeGathering failed:', error.message); return null }
    setGathering(null)

    const on = new Date().toISOString().slice(0, 10)
    const token = crypto.randomUUID().replace(/-/g, '')
    const { data: mem, error: memErr } = await supabase
      .from('gathering_memories')
      .insert({ space_id: g.space_id, gathering_id: g.id, title: `Tonight at the Village — ${g.title}`, happened_on: on, summary, token })
      .select('*')
      .single()
    if (memErr) { console.error('[4s] memory save failed:', memErr.message); return null }
    const row = mem as GatheringMemory
    setMemories(prev => [row, ...prev])
    return row
  }, [supabase])

  const setMusicUrl = useCallback(async (url: string) => {
    const g = gatheringRef.current
    if (!g) return
    const clean = url.trim() || null
    const { error } = await supabase.from('gatherings').update({ music_url: clean }).eq('id', g.id)
    if (!error) setGathering(prev => (prev ? { ...prev, music_url: clean } : prev))
  }, [supabase])

  const setPhotoAlbumUrl = useCallback(async (url: string) => {
    const g = gatheringRef.current
    if (!g) return
    const clean = url.trim() || null
    const { error } = await supabase.from('gatherings').update({ photo_album_url: clean }).eq('id', g.id)
    if (!error) setGathering(prev => (prev ? { ...prev, photo_album_url: clean } : prev))
  }, [supabase])

  const setPinnedNote = useCallback(async (text: string) => {
    const g = gatheringRef.current
    if (!g) return
    const clean = text.trim().slice(0, 120) || null
    setGathering(prev => (prev ? { ...prev, pinned_note: clean } : prev))
    const { error } = await supabase.from('gatherings').update({ pinned_note: clean }).eq('id', g.id)
    if (error) console.error('[4s] setPinnedNote failed:', error.message)
  }, [supabase])

  const setMenu = useCallback(async (items: MenuItem[]) => {
    const g = gatheringRef.current
    if (!g) return
    setGathering(prev => (prev ? { ...prev, menu: items } : prev))
    const { error } = await supabase.from('gatherings').update({ menu: items }).eq('id', g.id)
    if (error) console.error('[4s] setMenu failed:', error.message)
  }, [supabase])

  const setAgenda = useCallback(async (items: AgendaItem[]) => {
    const g = gatheringRef.current
    if (!g) return
    setGathering(prev => (prev ? { ...prev, agenda: items } : prev))
    const { error } = await supabase.from('gatherings').update({ agenda: items }).eq('id', g.id)
    if (error) console.error('[4s] setAgenda failed:', error.message)
  }, [supabase])

  const setPinnedContribution = useCallback(async (id: string | null) => {
    const g = gatheringRef.current
    if (!g) return
    setGathering(prev => (prev ? { ...prev, pinned_contribution_id: id } : prev))
    const { error } = await supabase.from('gatherings').update({ pinned_contribution_id: id }).eq('id', g.id)
    if (error) console.error('[4s] setPinnedContribution failed:', error.message)
  }, [supabase])

  const moderate = useCallback(async (id: string, status: 'visible' | 'hidden') => {
    const { error } = await supabase.from('guest_contributions').update({ status }).eq('id', id)
    if (!error) setContributions(prev => prev.map(c => (c.id === id ? { ...c, status } : c)))
  }, [supabase])

  const removeContribution = useCallback(async (id: string) => {
    const { error } = await supabase.from('guest_contributions').delete().eq('id', id)
    if (!error) setContributions(prev => prev.filter(c => c.id !== id))
  }, [supabase])

  const updateMemory = useCallback(async (id: string, patch: Partial<Pick<GatheringMemory, 'title' | 'summary' | 'status' | 'series'>>) => {
    const { error } = await supabase.from('gathering_memories').update(patch).eq('id', id)
    if (!error) setMemories(prev => prev.map(m => (m.id === id ? { ...m, ...patch } : m)))
  }, [supabase])

  const setGuestInfo = useCallback(async (info: GuestInfo) => {
    const sid = spaceRef.current
    if (!sid) return
    setGuestInfoState(info)
    const { error } = await supabase.from('shared_spaces').update({ guest_info: info }).eq('id', sid)
    if (error) console.error('[4s] setGuestInfo failed:', error.message)
  }, [supabase])

  const deleteMemory = useCallback(async (id: string) => {
    const { error } = await supabase.from('gathering_memories').delete().eq('id', id)
    if (!error) setMemories(prev => prev.filter(m => m.id !== id))
  }, [supabase])

  const setPetInfo = useCallback(async (info: PetInfo) => {
    const sid = spaceRef.current
    if (!sid) return
    setPetInfoState(info)
    const { error } = await supabase.from('shared_spaces').update({ pet_info: info }).eq('id', sid)
    if (error) console.error('[4s] setPetInfo failed:', error.message)
  }, [supabase])

  // Posting goes through set_board_note (2026-10-23): a plain update only
  // ever worked for the household's owner, so the other person's note
  // silently did not save. Falls back to the old update if the SQL is not in.
  const setBoardNote = useCallback(async (text: string) => {
    const sid = spaceRef.current
    if (!sid) return
    const clean = text.trim().slice(0, 160)
    setBoardNoteState(clean); setBoardNoteBy(userId); setBoardNoteSeenAt(null)
    const { error } = await supabase.rpc('set_board_note', { p_space: sid, p_note: clean })
    if (error) {
      const { error: e2 } = await supabase.from('shared_spaces')
        .update({ board_note: clean || null, board_note_by: userId, board_note_at: new Date().toISOString() })
        .eq('id', sid)
      if (e2) console.error('[4s] setBoardNote failed:', e2.message)
    }
  }, [supabase, userId])

  const seeBoardNote = useCallback(async () => {
    const sid = spaceRef.current
    if (!sid) return
    setBoardNoteSeenAt(new Date().toISOString())
    await supabase.rpc('see_board_note', { p_space: sid })
  }, [supabase])

  return {
    gathering, contributions, memories, ready,
    startGathering, openDoors, updatePrep, closeGathering, setMusicUrl, setPhotoAlbumUrl,
    setMenu, setAgenda, setPinnedContribution, setPinnedNote,
    moderate, removeContribution, updateMemory, deleteMemory,
    guestInfo, setGuestInfo,
    petInfo, setPetInfo,
    boardNote, setBoardNote, boardNoteBy, boardNoteSeenAt, seeBoardNote,
  }
}
