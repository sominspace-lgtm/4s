'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Header from '@/components/layout/Header'
import ThemeProvider from '@/components/ui/ThemeProvider'
import type { CustomThemeSeed } from '@/lib/constants/themes'
import SectionLabel from '@/components/ui/SectionLabel'
import CustomizePanel, { DEFAULT_SECTIONS, type SectionConfig } from '@/components/ui/CustomizePanel'
import QuickNote from '@/components/ui/QuickNote'
import UndoToast from '@/components/ui/UndoToast'
import SearchModal from '@/components/search/SearchModal'
import MobileNav from '@/components/ui/MobileNav'
import HomeBar, { type HomeBarGroup } from '@/components/ui/HomeBar'
import SubNav from '@/components/ui/SubNav'
import MeGrid from '@/components/ui/MeGrid'
import { useIdleAmbient } from '@/lib/hooks/useIdleAmbient'
import { useAutoRelock } from '@/lib/hooks/useAutoRelock'
import { useSharedVillageLayout } from '@/lib/hooks/useSharedVillageLayout'
import { useGathering } from '@/lib/hooks/useGathering'
import { useSharedSpaces } from '@/lib/hooks/useSharedSpaces'
import { useMail } from '@/lib/hooks/useMail'
import Village from '@/components/village/Village'
import type { VillageLayout } from '@/lib/village/layout'
import DailyBrief from '@/components/brief/DailyBrief'
import UnlockPanel from '@/components/ui/UnlockPanel'
import { createClient } from '@/lib/supabase/client'
import { saveLayout, type LayoutState } from '@/lib/persistence/saveLayout'
import { scrollToAnchor, goToSection } from '@/lib/utils/navigate'
import { ignoreShortcut } from '@/lib/utils/shortcuts'
import { mergeTodayBlocks, type TodayBlockConfig } from '@/lib/utils/todayBlocks'
import { mergeHomeBlocks, type HouseholdTabId } from '@/lib/utils/householdLayout'
import { mergeVillagePanelBlocks } from '@/lib/utils/villagePanel'
import { orderBy, startPage, type Arrangement } from '@/lib/utils/arrange'
import type { Mode } from '@/lib/constants/modes'
import { t } from '@/lib/i18n'
import { LangContext } from '@/lib/LangContext'
import { sharedSectionVisible } from '@/lib/utils/sharedAccess'
import { useWakeLock } from '@/lib/hooks/useWakeLock'
import { DEVICE_EVENT, DEVICE_KEYS, readDevice, writeDevice } from '@/lib/utils/deviceSettings'
import CalendarPage, { CALENDAR_VIEW_EVENT } from '@/components/calendar/CalendarPage'

// Faster first load (2026-10-26): Today and the village come with the page;
// every other tab fetches its code the first time it opens, and all of them
// are fetched quietly once the app is idle, so a tap still feels instant.
function TabLoading() {
  return <div aria-busy style={{ minHeight: 160, borderRadius: 16, background: 'var(--surface)', border: '1px solid var(--border)', opacity: 0.6 }} />
}
const loadConnectPanel = () => import('@/components/ui/ConnectPanel')
const ConnectPanel = dynamic(loadConnectPanel, { loading: TabLoading })
const loadShortcutHelp = () => import('@/components/ui/ShortcutHelp')
const ShortcutHelp = dynamic(loadShortcutHelp, { loading: TabLoading })
const loadNotificationsPanel = () => import('@/components/ui/NotificationsPanel')
const NotificationsPanel = dynamic(loadNotificationsPanel, { loading: TabLoading })
const loadArchivePanel = () => import('@/components/archive/ArchivePanel')
const ArchivePanel = dynamic(loadArchivePanel, { loading: TabLoading })
const loadYouTwo = () => import('@/components/checkin/YouTwo')
const YouTwo = dynamic(loadYouTwo, { loading: TabLoading })
const loadMyCalendar = () => import('@/components/calendar/MyCalendar')
const MyCalendar = dynamic(loadMyCalendar, { loading: TabLoading })
const loadSettingsPage = () => import('@/components/settings/SettingsPage')
const SettingsPage = dynamic(loadSettingsPage, { loading: TabLoading })
const loadMailPanel = () => import('@/components/ui/MailPanel')
const MailPanel = dynamic(loadMailPanel, { loading: TabLoading })
const loadTasksTab = () => import('@/components/work/TasksTab')
const TasksTab = dynamic(loadTasksTab, { loading: TabLoading })
const loadHabitsTab = () => import('@/components/habits/HabitsTab')
const HabitsTab = dynamic(loadHabitsTab, { loading: TabLoading })
const loadNotesHub = () => import('@/components/notes/NotesHub')
const NotesHub = dynamic(loadNotesHub, { loading: TabLoading })
const loadMailHub = () => import('@/components/mail/MailHub')
const MailHub = dynamic(loadMailHub, { loading: TabLoading })
const loadVaultHub = () => import('@/components/vault/VaultHub')
const VaultHub = dynamic(loadVaultHub, { loading: TabLoading })
const loadSmartHomePage = () => import('@/components/household/SmartHomePage')
const SmartHomePage = dynamic(loadSmartHomePage, { loading: TabLoading })
const loadKitchenHub = () => import('@/components/kitchen/KitchenHub')
const KitchenHub = dynamic(loadKitchenHub, { loading: TabLoading })
const loadMoneyHub = () => import('@/components/money/MoneyHub')
const MoneyHub = dynamic(loadMoneyHub, { loading: TabLoading })
const loadWishlistHub = () => import('@/components/watchlist/WishlistHub')
const WishlistHub = dynamic(loadWishlistHub, { loading: TabLoading })
const loadHouseholdHub = () => import('@/components/household/HouseholdHub')
const HouseholdHub = dynamic(loadHouseholdHub, { loading: TabLoading })
const loadSmartHomeOverlay = () => import('@/components/household/SmartHomeOverlay')
const SmartHomeOverlay = dynamic(loadSmartHomeOverlay, { loading: TabLoading })
const loadPlacesHub = () => import('@/components/places/PlacesHub')
const PlacesHub = dynamic(loadPlacesHub, { loading: TabLoading })
const loadShareInbox = () => import('@/components/share/ShareInbox')
const ShareInbox = dynamic(loadShareInbox, { loading: TabLoading })
const loadJarvis = () => import('@/components/jarvis/Jarvis')
const Jarvis = dynamic(loadJarvis, { loading: TabLoading })
const loadSharedSettings = () => import('@/components/layout/SharedSettings')
const SharedSettings = dynamic(loadSharedSettings, { loading: TabLoading })
const PREFETCH = [loadConnectPanel, loadShortcutHelp, loadNotificationsPanel, loadArchivePanel, loadYouTwo, loadMyCalendar, loadSettingsPage, loadMailPanel, loadTasksTab, loadHabitsTab, loadNotesHub, loadMailHub, loadVaultHub, loadSmartHomePage, loadKitchenHub, loadMoneyHub, loadWishlistHub, loadHouseholdHub, loadSmartHomeOverlay, loadPlacesHub, loadShareInbox, loadJarvis, loadSharedSettings]

interface Props {
  email: string
  userId: string
  isAnonymous: boolean
  /** Set from the httpOnly 4s-shared-mode cookie the PIN-login route stamps
   *  for the "Shared" tile. Restricts the whole session to Household only,
   *  regardless of which real account is actually signed in behind it —
   *  nothing personal (Village, Personal, Places) should be reachable from a
   *  shared/no-PIN entry point. */
  sharedMode: boolean
  /** ISO string from auth.users.created_at. Drives the Village's Life Tree. */
  accountCreatedAt: string | null
  /** ISO string of the last Village visit, from user_prefs.layout. */
  initialVillageLastSeen: string | null
  initialMilestonesSeen: string[] | null
  initialName: string | null
  initialTheme: string
  /** From user_prefs.custom_theme — only meaningful when initialTheme === 'custom'. */
  initialCustomTheme: CustomThemeSeed | null
  initialMode: string
  initialLayout: SectionConfig[] | null
  initialTodayBlocks: TodayBlockConfig[] | null
  initialNotifyPrefs: Record<string, boolean> | null
  initialHouseholdHomeBlocks: SectionConfig[] | null
  initialVillagePanelBlocks: SectionConfig[] | null
  initialVillageLayout: VillageLayout | null
  initialArrange: Arrangement | null
}

// Folded into Personal / Today / Household — strip from any saved layout so
// returning users don't see dangling, unrenderable section headings. Note
// that 'people' and 'money' are listed here now: they used to be live
// top-level ids and are Personal sub-tabs as of this change, so any layout
// saved before it still names them.
const DEPRECATED_SECTION_IDS = new Set([
  'wishlist',                                        // Wishlist is in Money (2026-10-25). Passwords has its own tile again (2026-10-26).
  'google', 'ourgoogle',                             // Google folded into the usual tabs (2026-10-25)
  'people',                                          // People page deleted (2026-10-23)
  'hhtoday',                                          // Household Today tab removed (2026-09-08)
  // 'wishlist' is its own section again (2026-10-20), so it is no longer here.
  'pulse', 'spending', 'capture',
  'relationship', 'shared',                          // → people
  'domains', 'growth',                              // → habits / notes
  'council',                                         // removed entirely (2026-09-01)
  'goals',                                          // folded into the Tasks section (2026-09-03, was Habits 2026-09-01)
  'work',                                            // → 'tasks' (2026-08-20)
  // 'personal' dissolved 2026-09-01 — Tasks/Goals/Habits/Notes/Money/People
  // are top-level sections again. mergeLayout strips the dangling 'personal'
  // and appends the six real ids from DEFAULT_SECTIONS. ('habits'/'people'/
  // 'money' were briefly listed here while they lived under Personal — they
  // are live section ids once more, so any old layout that still names them
  // keeps them.)
  'personal',
  // 'household' folded into four real top-level sections (2026-08-25) —
  // home/calendar/reference (smarthome deliberately excluded, see
  // DEFAULT_SECTIONS' own comment; 'routines' was briefly a fifth, folded
  // into Reference and removed the same day). mergeLayout appends the
  // missing new ones the same way it always has, so this is a one-line
  // migration, not a special case.
  'household',
  // NOTE: 'calendar' was deprecated here 2026-08-20 through 2026-08-25 (→ a
  // panel inside Today) and reused 2026-08-25 for Household's own Calendar
  // sub-tab promoted to top level — a different meaning, not a collision:
  // any layout saved during that window had a STANDALONE calendar tab that
  // no longer exists, gets stripped once by this same set (the id was still
  // deprecated when they last saved), and mergeLayout's own "append missing
  // defaults" step brings the NEW 'calendar' meaning back on next load.
  // NOTE: 'places' was briefly deprecated here (2026-08-20) when it folded
  // into Household, and came back out to top level a day later. Anyone whose
  // layout was saved during that window had it stripped; mergeLayout appends
  // missing DEFAULT_SECTIONS entries, so it returns on next load by itself.
  // 'calendar' deprecated again 2026-09-02 — folded back into a Home block
  // (see householdLayout.ts). Any layout that still names it gets it stripped.
  'calendar',
  // 'places-pins' merged into 'places' (2026-09-09) — the map now carries a
  // docked pin list, so a separate Pins pill is redundant. mergeLayout
  // strips the old id; 'places' and 'places-trips' stay.
  'places-pins',
  // Home and Me reorganised as ours and mine (2026-11-19): your calendar is
  // the Mine view of Home's one Calendar, and Gmail is a tab in Inbox. Deep
  // links to either still land there (see onNav).
  'mycalendar', 'gmail',
])

function mergeLayout(saved: SectionConfig[] | null): SectionConfig[] {
  if (!saved || !Array.isArray(saved)) return DEFAULT_SECTIONS
  const order = DEFAULT_SECTIONS.map(s => s.id)
  const out = saved.filter(s => !DEPRECATED_SECTION_IDS.has(s.id))
  const have = new Set(out.map(s => s.id))
  // A section added to DEFAULT_SECTIONS after this layout was saved is
  // spliced in next to its default neighbour, not appended — so e.g. a new
  // 'Household today' lands with the other Household sections, not at the
  // very bottom. Same approach mergeHomeBlocks uses.
  for (const def of DEFAULT_SECTIONS) {
    if (have.has(def.id)) continue
    const defIdx = order.indexOf(def.id)
    let at = out.length
    for (let i = 0; i < out.length; i++) {
      if (order.indexOf(out[i].id) > defIdx) { at = i; break }
    }
    out.splice(at, 0, def)
  }
  return out
}

// Anchors are places inside the Today tab, not tabs of their own.
const ANCHORS = new Set(['week-review', 'brief-calendar'])

const SECTION_GROUPS: Record<string, string> = {
  brief:     'mine',
  tasks:     'mine',
  habits:    'mine',
  notes:     'mine',
  money:     'mine',
  wishlist:  'mine',
  people:    'mine',
  checkins:  'mine',
  vault:     'mine',
  village:   'your world',
  places:    'ours',
  'places-trips': 'ours',
  'places-nearby': 'ours',
  upkeep:    'ours',
  // Household's own sub-tabs — real top-level sections for both personal
  // and shared use as of 2026-08-25 (used to nest one click behind a single
  // "Household" tab; still grouped visually in shared mode's Home Bar, see
  // HOME_BAR_GROUPS below, but the underlying sections are flat everywhere
  // now, not just in shared mode).
  home:      'ours',
  reference: 'ours',
  housecal:  'ours',
  smarthome: 'ours',
  settings:  'mine',
  mail:      'mine',
  kitchen:   'ours',
}

// The Home Bar's contexts (2026-08-25, made universal 2026-08-25) — one nav
// component and one visual design for both personal and shared use, not
// just the same relative order. This is the full superset (Calendar lives
// inside Household here); DashboardClient filters it down to whatever ids
// are actually in `navSections` for the current mode and, in shared mode
// only, additionally splits Calendar out into its own top-level icon (see
// groupsForMode/homeBarGroups below) — shared mode has no Today/Personal,
// personal mode has everything and keeps Calendar nested. Today folded into
// the Personal group (2026-09-01, "mix today into personal like the
// household tab") now that the app lands on the Village, not Today — so
// Personal covers Today + the personal hub, shown as a secondary pill row,
// exactly the way Household covers Home/Calendar/Reference. Tasks/goals/
// projects stay out of Household here on purpose: those are personal data
// gated behind a PIN even in shared mode (see VillageScene's
// districtLocked). Places got its own icon back (2026-08-25 fix) — nesting
// it one tap deep under a group made it noticeably harder to find than the
// old flat nav, and findability matters more than a smaller icon count.
//
// Routines folded into Household (2026-08-25) — it used to be its own
// "Life" icon next to Household, which put two closely-related groups side
// by side for no real reason; its own tab was then folded into Reference
// and removed the same day, so Household's group covers three tabs today
// (Home/Calendar/Reference) plus Smart Home. Label is "Household", not
// "Home", even though its first member's own id/tab-label is "home" —
// "Home" would otherwise mean three different things at once: the Village
// building you tap (which actually opens Smart Home, see panelContent.home
// in VillageScene.tsx), the individual "Home" tab inside this group (meals/
// chores), and the group icon itself. "Household" — the group's original
// pre-refactor name — only means the second and third of those, same as
// it always did.
//
// Smart Home ("Controls") always opens as an overlay (special-cased in
// onSelect below) rather than ever being a real navSections member —
// 'smarthome' is unconditionally kept regardless of navSections for that
// reason (see the filter logic below). Its standalone bottom-nav icon was
// removed (2026-09-01, "remove the control tab from the bottom navigation")
// — it's now reached from Household's own trailing "Controls" pill, or by
// tapping the Home cottage in the Village scene (panelContent.home in
// VillageScene.tsx).
// The bottom bar (2026-10-21 redesign): Today, Village, Home, Me, Places.
// Me opens to a grid of tiles ('me' is not a real section, just that grid).
// The Village is always on the bar, never tucked away ("features should not
// be hidden", 2026-10-21). On the shared iPad there is no Today or Me.
const ALL_HOME_BAR_GROUPS: HomeBarGroup[] = [
  { id: 'today',    icon: 'today',     label: 'Today',      members: ['brief'] },
  { id: 'village',  icon: 'village',   label: 'Village',    members: ['village'] },
  // Controls (smarthome) left the pill row 2026-09-03 — reached from the
  // Village Home cottage and a link on the Household Home tab instead.
  // Ours and mine (2026-11-19). Home is everything the two of you share,
  // Smart Home included; Me is only yours. Each thing lives in one place:
  // one Calendar (Ours / Mine) in Home, one Inbox in Me, Settings in the
  // header. On the shared screen there is no Me, so the shared inbox shows
  // under Home there (see homeBarGroups).
  { id: 'home',     icon: 'household', label: 'Home',       members: ['home', 'housecal', 'upkeep', 'kitchen', 'smarthome', 'reference'] },
  { id: 'me',       icon: 'personal',  label: 'Me',         members: ['me', 'tasks', 'mail', 'habits', 'notes', 'money', 'checkins', 'vault'] },
  { id: 'places',   icon: 'places',    label: 'Places',     members: ['places', 'places-trips', 'places-nearby'] },
]

// The words on the top bar inside a place.
const SUB_LABELS: Record<string, string> = {
  home: 'Home', housecal: 'Calendar', upkeep: 'Chores', kitchen: 'Kitchen', smarthome: 'Smart Home', reference: 'Collections', mail: 'Mail',
  places: 'Map', 'places-trips': 'Trips', 'places-nearby': 'Nearby',
}

export default function DashboardClient({ email, userId, isAnonymous, sharedMode, accountCreatedAt, initialVillageLastSeen, initialMilestonesSeen, initialName, initialTheme, initialCustomTheme, initialMode, initialLayout, initialTodayBlocks, initialNotifyPrefs, initialHouseholdHomeBlocks, initialVillagePanelBlocks, initialVillageLayout, initialArrange }: Props) {
  const [theme, setTheme] = useState(initialTheme)
  const [customTheme, setCustomTheme] = useState<CustomThemeSeed | null>(initialCustomTheme)
  // Fetch every tab's code once the first screen has settled.
  useEffect(() => {
    const run = () => { for (const load of PREFETCH) void load().catch(() => {}) }
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number }
    if (w.requestIdleCallback) w.requestIdleCallback(run)
    else { const t = setTimeout(run, 2000); return () => clearTimeout(t) }
  }, [])
  // Fetched here instead of on the server (see page.tsx's initialCustomTheme
  // comment) — this column may not exist yet if the migration hasn't been
  // run, and a failed select here just means "no custom theme", not a
  // broken dashboard for every user.
  useEffect(() => {
    if (theme !== 'custom') return
    createClient().from('user_prefs').select('custom_theme').eq('user_id', userId).single()
      .then(({ data, error }) => {
        if (!error && data?.custom_theme) setCustomTheme(data.custom_theme as CustomThemeSeed)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [mode, setMode] = useState<Mode>(initialMode as Mode)
  const [sections, setSections] = useState<SectionConfig[]>(mergeLayout(initialLayout))
  // Home-block customization (what's inside Household's Home tab) — owned
  // here because saveLayout() needs the FULL LayoutState to avoid the
  // five-writer bug its own header comment describes. (The Household and
  // Personal sub-tab customizers are both gone — those areas are top-level
  // sections now, managed by the main Customize-layout panel.)
  const [householdHomeBlocks, setHouseholdHomeBlocks] = useState<SectionConfig[]>(mergeHomeBlocks(initialHouseholdHomeBlocks))
  const [villagePanelBlocks, setVillagePanelBlocks] = useState<SectionConfig[]>(mergeVillagePanelBlocks(initialVillagePanelBlocks))
  // Bar order, page order, Today's blocks and the start page (lib/utils/arrange.ts).
  const [arrange, setArrange] = useState<Arrangement>(initialArrange ?? {})
  const [notifyPrefs, setNotifyPrefs] = useState<Record<string, boolean>>(initialNotifyPrefs ?? {})
  const [villageLayout, setVillageLayout] = useState<VillageLayout>(initialVillageLayout ?? {})

  const lang = 'en' as const
  // Shared devices (the wall iPad) land on the Village — it's the ambient
  // household view worth glancing at from across the room. A personal login
  // opens on Today, where your own day is (2026-09-01, reverted the
  // everyone-lands-on-Village change: on a phone it was an extra tap to
  // "what do I need to do today").
  const [activeTab, setActiveTab] = useState(() => sharedMode ? 'village' : startPage(initialArrange ?? {},
    ALL_HOME_BAR_GROUPS.map(g => ({ ...g, members: g.members.filter(m => !initialLayout?.some(s => s.id === m && s.hidden)) }))))
  // "Guests are over" (2026-10-16): a switch on the shared device that shows
  // only the village and the guest-safe pages, the same set a live gathering
  // uses, without having to start one. Kept on this device only.
  const [guestView, setGuestView] = useState(false)
  // Screen stays on in shared mode unless turned off in iPad settings (2026-10-19).
  const [keepAwake, setKeepAwake] = useState(true)
  const [sharedSettingsOpen, setSharedSettingsOpen] = useState(false)
  useEffect(() => {
    if (!sharedMode) return
    const read = () => {
      setGuestView(readDevice(DEVICE_KEYS.guestView) === '1')
      setKeepAwake(readDevice(DEVICE_KEYS.keepAwake) !== '0')
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read this device's saved settings once
    read()
    window.addEventListener(DEVICE_EVENT, read)
    return () => window.removeEventListener(DEVICE_EVENT, read)
  }, [sharedMode])
  const toggleGuestView = () => {
    const next = !guestView
    setGuestView(next)
    writeDevice(DEVICE_KEYS.guestView, next ? '1' : '0')
    if (next) setActiveTab('village')
  }
  useWakeLock(sharedMode && keepAwake)
  // A link straight to one page (?go=kitchen), for home-screen shortcuts and
  // iPhone Shortcuts widgets.
  useEffect(() => {
    const url = new URL(window.location.href)
    const go = url.searchParams.get('go')
    if (!go) return
    url.searchParams.delete('go')
    window.history.replaceState({}, '', url.toString())
    setTimeout(() => goToSection(go), 60)
  }, [])
  // Non-null = the unlock prompt is open. The value is what they tried to
  // reach ("Growth Forest") so the prompt can say why it's asking; an empty
  // string opens it with no specific destination (the header's own entry).
  const [unlockReason, setUnlockReason] = useState<string | null>(null)
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [connectOpen, setConnectOpen] = useState(false)
  // Back from Google's sign-in (?google=…) — open Connect so the result shows.
  // GoogleConnect clears the param itself once it has read it.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('google')) setConnectOpen(true)
  }, [])
  // A recipe sent from the "Save from any page" bookmarklet (?recipe=…): hand it to
  // the Kitchen and go there. It stays in session storage, not the address bar.
  useEffect(() => {
    const url = new URL(window.location.href)
    const r = url.searchParams.get('recipe')
    if (!r) return
    try { sessionStorage.setItem('4s:recipe-import', r) } catch { /* private mode */ }
    url.searchParams.delete('recipe')
    window.history.replaceState({}, '', url.toString())
    // After this effect pass, so the 4s:navigate listener (registered further down) is there to hear it.
    setTimeout(() => goToSection('kitchen'), 60)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [mailOpen, setMailOpen] = useState(false)
  // Just for the header's unread badge — MailPanel resolves its own space
  // and messages independently (same "called in more than one place, synced
  // by a shared event" pattern as useCaptures); 4s:mail-changed keeps this
  // count in sync with whatever the panel does.
  const { household: mailSpace } = useSharedSpaces(userId)
  const { unread: mailUnreadList } = useMail(mailSpace?.id ?? null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  // Village's Archive district needs to open this same panel from deep
  // inside the scene, where a direct prop callback can't reach (2026-08-24)
  // — same "navigate, then dispatch" cross-component pattern
  // app:open-add-task/app:focus-capture already use elsewhere.
  useEffect(() => {
    function onOpenArchive() { setArchiveOpen(true) }
    window.addEventListener('app:open-archive', onOpenArchive)
    return () => window.removeEventListener('app:open-archive', onOpenArchive)
  }, [])

  // Smart Home overlay (2026-08-25) — same "navigate, then dispatch"
  // cross-component pattern as Archive above; Village's Home tap calls
  // openSmartHome() (lib/utils/navigate.ts) rather than switching tabs, so
  // it can rise as a sheet over the still-visible Village instead of
  // replacing it. See SmartHomeOverlay's own header comment.
  const [smartHomeOpen, setSmartHomeOpen] = useState(false)
  useEffect(() => {
    function onOpenSmartHome() { setSmartHomeOpen(true) }
    window.addEventListener('app:open-smarthome', onOpenSmartHome)
    return () => window.removeEventListener('app:open-smarthome', onOpenSmartHome)
  }, [])

  // Frozen for the whole session on purpose: if this tracked the value we're
  // about to write, the "since you were last here" line would vanish under the
  // reader a moment after they arrived. The stamp moves, the story doesn't.
  const [villageLastSeen] = useState(initialVillageLastSeen)
  const villageSeenWritten = useRef(false)
  // All layout writes go through persist() into saveLayout(). The layout column
  // is one JSON blob, so a write has to carry everything: this ref always holds
  // the latest complete copy, so a callback created on first render can't write
  // old settings back over newer ones.
  const savedLayout = useRef<LayoutState>({
    sections: mergeLayout(initialLayout),
    todayBlocks: mergeTodayBlocks(initialTodayBlocks),
    householdHomeBlocks: mergeHomeBlocks(initialHouseholdHomeBlocks),
    villagePanelBlocks: mergeVillagePanelBlocks(initialVillagePanelBlocks),
    notifyPrefs: initialNotifyPrefs ?? {},
    villageLastSeen: initialVillageLastSeen ?? undefined,
    villageLayout: initialVillageLayout ?? {},
    milestonesSeen: initialMilestonesSeen ?? [],
    arrange: initialArrange ?? {},
  })
  const persist = useCallback((patch: Partial<LayoutState>) => {
    savedLayout.current = { ...savedLayout.current, ...patch }
    return saveLayout(userId, savedLayout.current)
  }, [userId])

  const markVillageSeen = useCallback(() => {
    if (villageSeenWritten.current) return
    villageSeenWritten.current = true
    void persist({ villageLastSeen: new Date().toISOString() })
  }, [persist])

  const [milestonesSeen, setMilestonesSeen] = useState<string[]>(initialMilestonesSeen ?? [])
  const ackMilestone = useCallback((id: string) => {
    const prev = savedLayout.current.milestonesSeen ?? []
    if (prev.includes(id)) return
    const next = [...prev, id]
    setMilestonesSeen(next)
    void persist({ milestonesSeen: next })
  }, [persist])

  async function changeNotifyPrefs(next: Record<string, boolean>) {
    setNotifyPrefs(next)
    await persist({ notifyPrefs: next })
  }

  async function changeVillageLayout(next: VillageLayout) {
    setVillageLayout(next)
    await persist({ villageLayout: next })
  }
  // The village arrangement is shared across the couple (round 62) — one
  // row per shared space, both partners on the same layout, live. Falls
  // back to the personal layout above when there's no shared space (or the
  // migration hasn't run).
  const sharedVillage = useSharedVillageLayout(userId, villageLayout, changeVillageLayout)
  const gathering = useGathering(userId)

  async function changeHouseholdHomeBlocks(next: SectionConfig[]) {
    setHouseholdHomeBlocks(next)
    await persist({ householdHomeBlocks: next })
  }

  async function changeVillagePanelBlocks(next: SectionConfig[]) {
    setVillagePanelBlocks(next)
    await persist({ villagePanelBlocks: next })
  }

  function changeArrangement(patch: { sections?: SectionConfig[]; arrange?: Arrangement }) {
    if (patch.sections) setSections(patch.sections)
    if (patch.arrange) setArrange(patch.arrange)
    void persist(patch)
  }

  // Tab navigation from anywhere (Today's summary cards, search).
  // 'week-review' and 'brief-calendar' are anchors inside the
  // Today tab rather than tabs of their own.
  useEffect(() => {
    function onNav(e: Event) {
      const raw = (e as CustomEvent<string>).detail
      // Wishlist is a tab in Money (2026-10-25).
      if (raw === 'wishlist') {
        setActiveTab('money')
        setTimeout(() => window.dispatchEvent(new CustomEvent('4s:open-wishlist')), 80)
        requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
        return
      }
      // Old homes of things that moved (2026-11-19): your calendar is the Mine
      // view of Home's Calendar, Gmail is a tab in Inbox.
      if (raw === 'mycalendar' || raw === 'gmail') {
        setActiveTab(raw === 'mycalendar' ? 'housecal' : 'mail')
        setTimeout(() => window.dispatchEvent(raw === 'mycalendar'
          ? new CustomEvent(CALENDAR_VIEW_EVENT, { detail: 'mine' })
          : new CustomEvent('4s:mail-gmail')), 80)
        requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
        return
      }
      const id = raw
      const anchor = ANCHORS.has(id) ? id : null
      if (!anchor) {
        // A deep link (search, a Brief card, a Village panel) to a section
        // the user hid via Customize should reveal it for the session
        // rather than dead-end on the first visible tab.
        setSections(prev => prev.some(s => s.id === id && s.hidden)
          ? prev.map(s => (s.id === id ? { ...s, hidden: false } : s))
          : prev)
      }
      setActiveTab(anchor ? 'brief' : id)
      // scrollToAnchor retries until the target mounts and verifies the
      // scroll actually happened — see lib/utils/navigate.ts for why both
      // are necessary.
      if (anchor) scrollToAnchor(anchor)
      else requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
    }
    window.addEventListener('4s:navigate', onNav)
    return () => window.removeEventListener('4s:navigate', onNav)
  }, [])

  // Global keyboard shortcuts. ⌘/ opens Search (⌘K is Quick Note's alone,
  // see QuickNote — they used to collide). Bare letters (t/h/c) and `/`
  // and `?` are gated by ignoreShortcut() so they never fire while you're
  // typing in a field or a dialog is open. `t`/`h` navigate first because
  // only the active tab is mounted, so MasterDashboard/HabitTracker have to
  // exist before their open-form event lands.
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === '/') { e.preventDefault(); setSearchOpen(s => !s); return }
      if (e.key === 'Escape') { setSearchOpen(false); setShortcutHelpOpen(false); return }
      if (sharedMode || ignoreShortcut(e)) return
      if (e.key === 't') { e.preventDefault(); goToSection('tasks'); setTimeout(() => window.dispatchEvent(new CustomEvent('app:open-add-task')), 60) }
      else if (e.key === 'h') { e.preventDefault(); goToSection('habits'); setTimeout(() => window.dispatchEvent(new CustomEvent('app:open-add-habit')), 60) }
      else if (e.key === 'c') { e.preventDefault(); window.dispatchEvent(new CustomEvent('app:open-quick-capture')) }
      else if (e.key === '/') { e.preventDefault(); setSearchOpen(true) }
      else if (e.key === '?') { e.preventDefault(); setShortcutHelpOpen(o => !o) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sharedMode])

  // The quiet waiting-reminder that used to live here as a tab-only
  // Notification() call is now a real server push (app/api/cron/daily, once a
  // day via Vercel Cron) — same rule (at most once a day, named not counted,
  // "waiting" not "missed"), just actually reaching you when the tab isn't
  // open. See the Notifications panel for the per-kind toggles.

  // Shared-mode section ids — everything Household used to bundle, plus
  // Village and Places. Now that Household's sub-tabs are real top-level
  // ids (2026-08-25), this is a plain id list, not a flatMap over one
  // wrapping 'household' entry.
  // Shared-device access rules live in lib/utils/sharedAccess.ts (unit
  // tested). guestMode = a gathering is actually live on this shared
  // device — it clamps the reachable sections down to the guest-safe set
  // until the gathering ends.
  const guestMode = sharedMode && (gathering.gathering?.phase === 'live' || guestView)

  const visible = sections.filter(s =>
    !s.hidden
    // Shared mode sees Household's sections, the Village and Places. The
    // Village is drawn FROM personal data (plants are habits, buildings are
    // tasks), which is deliberate here: it's a shared household device, so
    // seeing each other's shape-of-the-week is the point. Going from that
    // picture into the actual data still requires a PIN — see UnlockPanel
    // and the `locked` prop on Village. Places is different: it's a real
    // working surface, not a picture, so instead of locking it we scope it
    // to shared-only content (see PlacesHub's sharedOnly).
    && (!sharedMode || sharedSectionVisible(s.id, guestMode))
  )

  // Sections are flat now for both personal and shared use (2026-08-25) —
  // the old shared-mode-only flatMap over a single 'household' entry is
  // gone because there's no wrapping entry left to expand. `navSections` is
  // kept as its own name (rather than using `visible` directly at the call
  // sites below) so a future difference between "the customizable layout"
  // and "what the nav bar renders" has an obvious place to live again.
  const navSections = visible

  // ALL_HOME_BAR_GROUPS filtered to what's actually reachable this mode
  // (2026-08-25). Every member has to be a real, visible section or its
  // group is dropped entirely (e.g. shared mode has no 'brief'/'personal',
  // so the Personal group — which now covers both — vanishes rather than
  // rendering an empty icon).
  // 'village' is a permanent Home Bar icon in both modes now (2026-08-31) —
  // it sits between Personal and Household. (It briefly lost its personal-
  // mode icon in favour of a Today preview / a cross-tab band; the user
  // wanted it back as a plain tab.)
  // 'smarthome' is never a navSections member (it's overlay-only, see
  // ALL_HOME_BAR_GROUPS's own comment above) so it needs its own bypass of
  // the navIds check below, unconditionally — round two above briefly also
  // gated it to shared-mode-only alongside village, which silently dropped
  // the Controls icon from personal mode's Home Bar entirely (2026-08-25,
  // caught and reverted the same day: "add smarthome back").
  const navIds = new Set(navSections.map(s => s.id))
  // Calendar folded back into a Home block 2026-09-02 — no longer a section,
  // so no shared-mode split-out. Household's group is Home/Reference/Smart
  // Home in both modes now.
  const groupsForMode = ALL_HOME_BAR_GROUPS
    .filter(g => !sharedMode || g.id !== 'me')
    .map(g => (sharedMode && g.id === 'home' ? { ...g, members: [...g.members, 'mail'] } : g))
  // Then in this person's own order. Me always opens on its grid.
  const arrangedGroups = orderBy(groupsForMode, arrange.bar, g => g.id).map(g => {
    const pages = orderBy(g.members.filter(m => m !== 'me'), arrange.pages?.[g.id], m => m)
    return { ...g, members: g.id === 'me' ? ['me', ...pages] : pages }
  })
  const homeBarGroups = arrangedGroups
    .map(g => ({
      ...g,
      members: g.members.filter(m => {
        if (m === 'me') return true
        return navIds.has(m)
      }),
    }))
    .filter(g => g.members.length > 0)
  const go = (id: string) => { setActiveTab(id); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  // Tab mode: only the active section renders. If the active tab was hidden
  // (customize / simple mode), fall back to the first visible one.
  const currentTab = (activeTab === 'me' && !sharedMode) || navSections.some(s => s.id === activeTab) ? activeTab : (navSections[0]?.id ?? 'brief')

  // Idle/ambient mode (2026-08-25) — the wall-mounted "Shared" device is
  // meant to sit untouched as a picture frame, not a dashboard left open.
  // Only armed in sharedMode (see useIdleAmbient's own comment); only
  // actually hides chrome when Village is the visible tab, so switching to
  // Household/Places from a shared device isn't fighting a vanishing nav.
  // A longer idle grace while the village is open to guests (2026-08-29) —
  // the wall iPad shouldn't dim mid-gathering.
  const [idleAmbient, resetIdleTimer] = useIdleAmbient(sharedMode, gathering.gathering ? 300_000 : undefined)
  const ambient = idleAmbient && currentTab === 'village'
  // Left on another page for five minutes, the shared screen goes back to the
  // village (2026-10-16), so a guest walking up sees the picture, not a list.
  // Not from the Kitchen: a recipe can sit open for a long time while cooking.
  const [awayIdle] = useIdleAmbient(sharedMode && currentTab !== 'village' && currentTab !== 'kitchen', 300_000)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- an idle timer firing is an outside event
    if (awayIdle) setActiveTab('village')
  }, [awayIdle])

  // The other half of the same privacy story (2026-08-25) — useIdleAmbient
  // above only ever arms in sharedMode. This arms the opposite case: once
  // someone has unlocked THIS device into their own account (see
  // UnlockPanel), it signs back into the shared view after a few inactive
  // minutes, so a personal session left open on the wall iPad doesn't just
  // sit there indefinitely. No-ops entirely on a personal phone/laptop that
  // never went through shared mode — see useAutoRelock's own comment.
  useAutoRelock(sharedMode)

  // Tab mode only renders one section at a time, so its group header always
  // shows — there's no neighbouring section above it to already be carrying
  // the same group label the way a stacked scroll-through view would need.
  function sectionLabel(id: string): { label: string; group?: string } {
    const group = SECTION_GROUPS[id]

    const LABELS: Record<string, string> = {
      brief: t('Today', lang), village: t('Village', lang), places: t('Places', lang),
      'places-trips': t('Trips', lang), 'places-nearby': t('Nearby', lang),
      // Personal areas — top-level sections as of 2026-09-01 (was one
      // "Personal" tab with an internal switcher).
      tasks: t('Tasks', lang), habits: t('Habits', lang),
      notes: t('Notes', lang), money: t('Money', lang), wishlist: t('Wishlist', lang), people: t('People', lang), checkins: 'Check-ins', vault: t('Passwords', lang), mail: sharedMode ? t('Mail', lang) : 'Inbox', kitchen: t('Kitchen', lang),
      smarthome: 'Smart Home',
      // Household's own sub-tabs — real top-level sections now, for both
      // personal and shared use (2026-08-25). Smart Home isn't here: it's
      // overlay-only, never a tab (see SmartHomeOverlay).
      home: t('Home', lang),
      upkeep: t('Upkeep', lang),
      // Renamed from Reference (2026-10-19): it is the household's collections,
      // shared notes, and the two of you.
      reference: t('Collections', lang),
      // The Google pages (2026-10-24).
      housecal: 'Calendar', settings: 'Settings',
      me: 'Me',
    }

    return { label: LABELS[id] ?? id, group }
  }

  function renderSection(id: string) {
    const { label, group } = sectionLabel(id)

    // No section label while ambient — the picture-frame default shouldn't
    // caption itself "VILLAGE" above the scene.
    // Inside a place with more than one page, the top bar replaces the
    // section heading: a row of pages (Home, Places), or a back link to the
    // grid inside Me.
    const g = homeBarGroups.find(x => x.members.includes(id))
    const subnav = ambient && id === 'village' ? null
      : g?.id === 'me' && id !== 'me'
        ? <SubNav key={`nav-${id}`} activeId={id} onSelect={go} back={{ label: 'Me', title: label, onClick: () => go('me') }} />
        : g && g.id !== 'me' && g.members.length > 1
          ? <SubNav key={`nav-${id}`} items={g.members.map(m => ({ id: m, label: SUB_LABELS[m] ?? sectionLabel(m).label }))} activeId={id} onSelect={go} />
          : null
    const heading = ambient && id === 'village' ? null : subnav ?? (
      <SectionLabel key={`lbl-${id}`} style={{ marginTop: 0 }} group={group}>
        {label}
      </SectionLabel>
    )

    const body = (() => {
      switch (id) {
        case 'me':       return <MeGrid key="me" visible={navIds} order={homeBarGroups.find(g => g.id === 'me')?.members} onOpen={go} userId={userId} />
        case 'brief':    return <DailyBrief key="brief" userId={userId} mode={mode} arrange={arrange} />
        case 'village':  return <Village key="village" userId={userId} accountCreatedAt={accountCreatedAt} lastSeen={villageLastSeen} onSeen={markVillageSeen} locked={sharedMode} onLockedNavigate={setUnlockReason} layout={sharedVillage.layout} onChangeLayout={sharedVillage.setLayout} ambient={ambient} resetIdleTimer={resetIdleTimer} gathering={gathering.gathering} onStartGathering={gathering.startGathering} onOpenDoors={gathering.openDoors} onUpdatePrep={gathering.updatePrep} onCloseGathering={gathering.closeGathering} guestCount={gathering.contributions.filter(c => c.status === 'visible').length} contributions={gathering.contributions} memories={gathering.memories} onSetMusicUrl={gathering.setMusicUrl} onSetPhotoAlbumUrl={gathering.setPhotoAlbumUrl} onModerate={gathering.moderate} onRemoveContribution={gathering.removeContribution} onUpdateMemory={gathering.updateMemory} onDeleteMemory={gathering.deleteMemory} guestInfo={gathering.guestInfo} onSetGuestInfo={gathering.setGuestInfo} onSetMenu={gathering.setMenu} onSetAgenda={gathering.setAgenda} onSetPinnedContribution={gathering.setPinnedContribution} onSetPinnedNote={gathering.setPinnedNote} petInfo={gathering.petInfo} onSetPetInfo={gathering.setPetInfo} boardNote={gathering.boardNote} panelBlocks={villagePanelBlocks} onChangePanelBlocks={changeVillagePanelBlocks} milestonesSeen={milestonesSeen} onAckMilestone={ackMilestone} guestView={sharedMode && guestView} />
        // Personal areas — one section id each (2026-09-01). Goals folded
        // into the Tasks section 2026-09-03 (see TasksTab).
        case 'tasks':    return <TasksTab key="tasks" userId={userId} />
        case 'habits':   return <HabitsTab key="habits" userId={userId} />
        case 'notes':    return <div key="notes" className="roomy"><NotesHub userId={userId} /></div>
        case 'mail':     return <MailHub key="mail" userId={userId} sharedMode={sharedMode} />
        case 'money':    return <div key="money" className="roomy"><MoneyHub userId={userId} /></div>
        // Wishlist left Money for its own tab (2026-10-20).
        case 'wishlist': return <div key="wishlist" className="roomy"><WishlistHub userId={userId} /></div>
        // Check-ins are their own page (2026-10-21), a tile in Me and a card on Today.
        // Google lives inside the usual tabs (2026-10-25): Calendar here and
        // in Home, the inbox in Tasks and Mail, Drive in Notes and Collections.
        case 'settings': return <div key="settings" className="roomy"><SettingsPage userId={userId} actions={{
          theme: () => window.dispatchEvent(new CustomEvent('app:open-theme-picker', { detail: { tab: 'theme' } })),
          connect: () => setConnectOpen(true), notifications: () => setNotificationsOpen(true),
          customize: () => setCustomizeOpen(true), archive: () => setArchiveOpen(true),
          ipad: sharedMode ? () => setSharedSettingsOpen(true) : undefined,
          signOut: async () => { await createClient().auth.signOut(); window.location.href = '/login' },
        }} /></div>
        case 'checkins': return <YouTwo key="checkins" userId={userId} />
        case 'vault':    return <div key="vault" className="roomy"><VaultHub userId={userId} /></div>
        case 'smarthome': return <SmartHomePage key="smarthome" userId={userId} userEmail={email} homeBlocks={householdHomeBlocks} onChangeHomeBlocks={changeHouseholdHomeBlocks} sharedMode={sharedMode} onLockedNavigate={setUnlockReason} />
        case 'kitchen':  return <div key="kitchen" className="roomy"><KitchenHub userId={userId} sharedMode={sharedMode} /></div>
        // Places (2026-09-09) — the map carries a docked pin list, so it's
        // one "Places" pill plus "Trips", each a <PlacesHub forcedTab>.
        case 'places':       return <PlacesHub key="places" userId={userId} theme={theme} sharedOnly={sharedMode} forcedTab="map" />
        case 'places-trips': return <PlacesHub key="places-trips" userId={userId} theme={theme} sharedOnly={sharedMode} forcedTab="trips" />
        case 'places-nearby': return <PlacesHub key="places-nearby" userId={userId} theme={theme} sharedOnly={sharedMode} forcedTab="nearby" />
        // Home / Upkeep / Reference — one <HouseholdHub forcedTab> per
        // section. Smart Home only renders inside SmartHomeOverlay.
        // One Calendar (2026-11-19): Ours is the house's, Mine is yours.
        case 'housecal':
          return <CalendarPage key={id} sharedMode={sharedMode}
            ours={<HouseholdHub userId={userId} userEmail={email} homeBlocks={householdHomeBlocks} onChangeHomeBlocks={changeHouseholdHomeBlocks} sharedMode={sharedMode} guestMode={guestMode} onLockedNavigate={setUnlockReason} forcedTab="calendar" boardNote={gathering.boardNote} onSetBoardNote={gathering.setBoardNote} boardNoteBy={gathering.boardNoteBy} boardNoteSeenAt={gathering.boardNoteSeenAt} onSeeBoardNote={gathering.seeBoardNote} />}
            mine={<div className="roomy"><MyCalendar userId={userId} /></div>} />
        case 'home': case 'upkeep': case 'reference':
          return <HouseholdHub key={id} userId={userId} userEmail={email} homeBlocks={householdHomeBlocks} onChangeHomeBlocks={changeHouseholdHomeBlocks} sharedMode={sharedMode} guestMode={guestMode} onLockedNavigate={setUnlockReason} forcedTab={id as HouseholdTabId} boardNote={gathering.boardNote} onSetBoardNote={gathering.setBoardNote} boardNoteBy={gathering.boardNoteBy} boardNoteSeenAt={gathering.boardNoteSeenAt} onSeeBoardNote={gathering.seeBoardNote} />
        default: return null
      }
    })()

    return <>{heading}{body}</>
  }

  return (
    <LangContext.Provider value={lang}>
    <ThemeProvider theme={theme} customTheme={customTheme}>
      {/* Guest space notice — honest, quiet, dismissed by saving the space.
          Sits above the header so it reads as environment, not content. */}
      {isAnonymous && (
        <a href="/account" style={{
          display: 'block', textAlign: 'center', textDecoration: 'none',
          fontSize: '0.7rem', fontFamily: 'var(--font-body)', color: 'var(--muted)',
          padding: '0.45rem 1rem', borderBottom: '1px solid var(--border)',
          background: 'color-mix(in srgb, var(--gold) 6%, transparent)',
        }}>
          You&apos;re exploring as a guest. Your space lives only in this browser.{' '}
          <span style={{ color: 'var(--gold)' }}>Keep it →</span>
        </a>
      )}
      {/* All of the chrome below is hidden in ambient/idle mode (2026-08-25)
          — the wall-mounted device should read as a picture frame, not an
          app with the light left on. Any tap/drag anywhere resets the idle
          timer (see useIdleAmbient), so this reappears the instant someone
          actually touches the screen. */}
      {!ambient && (
        <Header
          email={email} userId={userId} initialName={initialName} sharedMode={sharedMode}
          onUnlock={() => setUnlockReason('')}
          onCapture={() => window.dispatchEvent(new CustomEvent('app:open-quick-capture'))}
          initialTheme={theme} initialMode={mode} customTheme={customTheme}
          onThemeChange={setTheme} onModeChange={setMode} onCustomThemeChange={setCustomTheme}
          onCustomize={() => setCustomizeOpen(true)}
          onSettings={() => go('settings')}
          onSearch={() => setSearchOpen(true)}
          onArchive={() => setArchiveOpen(true)}
          onConnect={() => setConnectOpen(true)}
          onNotifications={() => setNotificationsOpen(true)}
          onMail={() => setMailOpen(true)}
          mailUnread={mailUnreadList.length}
          guestView={guestMode} onToggleGuestView={gathering.gathering?.phase === 'live' ? undefined : toggleGuestView}
          onOpenSharedSettings={() => setSharedSettingsOpen(true)}
        />
      )}

      {/* A quick note lands in the backing account's own notes, and search
          reaches personal data, so neither is on the shared screen. */}
      {!sharedMode && <QuickNote />}
      <UnlockPanel open={unlockReason !== null} reason={unlockReason} onClose={() => setUnlockReason(null)} />

      {!sharedMode && <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />}
      <UndoToast />
      <ShortcutHelp open={shortcutHelpOpen} onClose={() => setShortcutHelpOpen(false)} />
      <ArchivePanel open={archiveOpen} onClose={() => setArchiveOpen(false)} userId={userId} accountCreatedAt={accountCreatedAt} />
      <CustomizePanel open={customizeOpen} sections={sections} arrange={arrange} groups={groupsForMode} pageLabel={id => (id === 'mail' ? undefined : SUB_LABELS[id]) ?? sectionLabel(id).label} canPickStart={!sharedMode} onChange={changeArrangement} onClose={() => setCustomizeOpen(false)} />
      {!sharedMode && <ShareInbox />}
      {sharedMode && (
        <SharedSettings open={sharedSettingsOpen} onClose={() => setSharedSettingsOpen(false)}
          guestView={guestMode} onToggleGuestView={gathering.gathering?.phase === 'live' ? undefined : toggleGuestView}
          panelBlocks={villagePanelBlocks} onChangePanelBlocks={changeVillagePanelBlocks} />
      )}
      {!sharedMode && !ambient && <Jarvis />}
      <ConnectPanel open={connectOpen} userId={userId} userEmail={email} onClose={() => setConnectOpen(false)} />
      <MailPanel open={mailOpen} userId={userId} onClose={() => setMailOpen(false)} />
      <NotificationsPanel open={notificationsOpen} prefs={notifyPrefs} onChange={changeNotifyPrefs} onClose={() => setNotificationsOpen(false)} />

      {/* Bottom padding bumped 4rem→6rem (2026-08-25) — HomeBar is now the
          nav for every viewport, not just mobile, and its two-row state
          (a context with sub-destinations open) is taller than the old
          mobile-only BottomNav this used to just clear. */}
      <main style={{ maxWidth: ambient ? 'none' : 'min(1240px, 94vw)', margin: '0 auto', padding: ambient ? 0 : '1.2rem 2rem 6rem' }}>
        {/* The week review sits under More on Today now (2026-10-26). */}
        {/* A note from the other one on the board shows on Today until you
            say you saw it (2026-10-23). */}
        {currentTab === 'brief' && !sharedMode && gathering.boardNote && gathering.boardNoteBy && gathering.boardNoteBy !== userId && !gathering.boardNoteSeenAt && (
          <div className="organic" style={{
            display: 'flex', alignItems: 'center', gap: '0.8rem', flexWrap: 'wrap', margin: '0 0 1rem', padding: '0.9rem 1.1rem',
            background: 'color-mix(in srgb, var(--rose) 8%, var(--surface))', border: '1px solid color-mix(in srgb, var(--rose) 24%, var(--border))',
          }}>
            <div style={{ flex: 1, minWidth: '12rem' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>A note on the board</div>
              <div style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: '1.15rem', color: 'var(--text)' }}>{gathering.boardNote}</div>
            </div>
            <button onClick={() => { void gathering.seeBoardNote() }} className="btn btn-primary press" style={{ minHeight: 44 }}>Got it ♥</button>
          </div>
        )}
        {(() => {
          // 'me' is the Me grid, not a saved section, so it is not in navSections.
          const s = currentTab === 'me' ? { id: 'me' } : navSections.find(v => v.id === currentTab)
          // key + .tab-in means React remounts on every tab change, so
          // the entrance animation replays instead of firing once on
          // first render and never again.
          return s ? <div key={s.id} id={`section-${s.id}`} className="tab-in">{renderSection(s.id)}</div> : null
        })()}
      </main>
      {!ambient && !sharedMode && <MobileNav onCapture={() => window.dispatchEvent(new CustomEvent('app:open-quick-capture'))} />}
      {/* One nav component for both modes now (2026-08-25) — same design
          everywhere, not just the same relative order. homeBarGroups is
          ALL_HOME_BAR_GROUPS filtered down to whatever's actually in
          navSections for this mode (Today/Personal only exist in personal
          mode; Controls is special-cased below, same as before). */}
      {!ambient && (
        <HomeBar
          groups={homeBarGroups}
          activeId={currentTab}
          onSelect={go}
        />
      )}
      <SmartHomeOverlay
        open={smartHomeOpen} onClose={() => setSmartHomeOpen(false)}
        userId={userId} userEmail={email}
        homeBlocks={householdHomeBlocks} onChangeHomeBlocks={changeHouseholdHomeBlocks}
        sharedMode={sharedMode} onLockedNavigate={setUnlockReason}
      />
    </ThemeProvider>
    </LangContext.Provider>
  )
}
