// Per-kind display spec for places (2026-08-12).
//
// A single flat taxonomy on purpose, not a category/subcategory tree — the
// spec this feature grew from listed pickleball, tennis, restaurants, cafes,
// parks, beaches, trails, shops, hotels and "favourite places" as one list of
// things people actually say, and a tree would force a decision ("is a beach
// under Outdoors or its own thing?") nobody asked to make.
//
// `kind` on the places row is free text, not a check constraint — see
// supabase/migrations/places_travel.sql for why. PLACE_KINDS is the render
// spec for the kinds this client knows about; `place` is the fallback for
// anything else (an older client, a bot writing an unrecognised kind, or a
// kind added here later without a migration). Falling back to `place` means
// an unknown kind is visible-but-unstyled, never lost.
//
// `fields` describes what PlaceKindFields renders from a place's `details`
// jsonb — display and edit only. Nothing here is ever filtered or sorted on;
// `kind` itself (the real column) is what filters use.

export type FieldType = 'text' | 'select' | 'bool' | 'url'

export interface KindField {
  key: string
  label: string
  type: FieldType
  options?: string[]
  placeholder?: string
}

export interface KindSpec {
  label: string
  icon: string
  color: string // a CSS custom property name, e.g. '--amber'
  fields: KindField[]
}

// One open + one close time (2026-09-09), stored in `details` as "HH:MM".
// A single window, not per-day — enough for a live "Open now" badge on the
// kinds where "is it worth going right now" is the real question. See
// lib/utils/placeHours.ts.
const HOURS_FIELDS: KindField[] = [
  { key: 'open', label: 'Opens', type: 'text', placeholder: '09:00' },
  { key: 'close', label: 'Closes', type: 'text', placeholder: '21:00' },
]

export const PLACE_KINDS: Record<string, KindSpec> = {
  restaurant: {
    label: 'Restaurant', icon: '◍', color: '--amber',
    fields: [
      { key: 'cuisine', label: 'Cuisine', type: 'text', placeholder: 'e.g. ramen' },
      { key: 'price_level', label: 'Price', type: 'select', options: ['$', '$$', '$$$', '$$$$'] },
      { key: 'reservation', label: 'Reservation', type: 'text', placeholder: 'notes on booking' },
      ...HOURS_FIELDS,
    ],
  },
  cafe: {
    label: 'Cafe', icon: '◔', color: '--amber',
    fields: [
      { key: 'good_for', label: 'Good for', type: 'text', placeholder: 'e.g. working, quiet mornings' },
      { key: 'wifi', label: 'Wifi', type: 'bool' },
      ...HOURS_FIELDS,
    ],
  },
  bar: {
    label: 'Bar', icon: '◑', color: '--rose',
    fields: [
      { key: 'vibe', label: 'Vibe', type: 'text' },
      ...HOURS_FIELDS,
    ],
  },
  court: {
    label: 'Court', icon: '◫', color: '--emerald',
    fields: [
      { key: 'sport', label: 'Sport', type: 'text', placeholder: 'pickleball, tennis...' },
      { key: 'surface', label: 'Surface', type: 'text' },
      { key: 'indoor_outdoor', label: 'Indoor / outdoor', type: 'select', options: ['indoor', 'outdoor'] },
      { key: 'lights', label: 'Lights', type: 'bool' },
      { key: 'reservation_required', label: 'Reservation required', type: 'bool' },
      { key: 'booking_url', label: 'Booking link', type: 'url' },
      { key: 'fee', label: 'Fee', type: 'text' },
      ...HOURS_FIELDS,
    ],
  },
  gym: {
    label: 'Gym', icon: '◪', color: '--emerald',
    fields: [
      { key: 'membership', label: 'Membership', type: 'text', placeholder: 'day pass, monthly...' },
      { key: 'day_pass_cost', label: 'Day pass cost', type: 'text' },
      { key: 'amenities', label: 'Amenities', type: 'text', placeholder: 'showers, sauna, classes...' },
    ],
  },
  park: {
    label: 'Park', icon: '◉', color: '--emerald',
    fields: [
      { key: 'amenities', label: 'Amenities', type: 'text', placeholder: 'trails, dog park, picnic...' },
    ],
  },
  beach: {
    label: 'Beach', icon: '≈', color: '--slate',
    fields: [
      { key: 'parking', label: 'Parking', type: 'text' },
    ],
  },
  trail: {
    label: 'Trail', icon: '⟿', color: '--emerald',
    fields: [
      { key: 'distance', label: 'Distance', type: 'text' },
      { key: 'difficulty', label: 'Difficulty', type: 'select', options: ['easy', 'moderate', 'hard'] },
    ],
  },
  hotel: {
    label: 'Hotel', icon: '◧', color: '--purple',
    fields: [
      { key: 'check_in', label: 'Check-in', type: 'text' },
      { key: 'nightly_rate', label: 'Nightly rate', type: 'text' },
    ],
  },
  shop: {
    label: 'Shop', icon: '◨', color: '--slate',
    fields: [
      { key: 'sells', label: 'Sells', type: 'text' },
    ],
  },
  // A public/usable restroom worth remembering on its own, not attached to
  // any particular business (2026-09-24) — the code for one still lives on
  // its pin via PlaceBathroomCode.tsx, same as a bathroom code saved on a
  // cafe or restaurant pin. Same 🚻 glyph as that widget, for one visual
  // language across "this pin has a bathroom" and "this pin has its code".
  bathroom: {
    label: 'Bathroom', icon: '🚻', color: '--slate',
    fields: [],
  },
  activity: {
    label: 'Activity', icon: '✳', color: '--purple',
    fields: [
      { key: 'booking_url', label: 'Booking link', type: 'url' },
      ...HOURS_FIELDS,
    ],
  },
  // A pin whose whole point is "we should go here together" (2026-08-24).
  // Distinct from the date_ideas table rather than a duplicate of it: an
  // idea can exist with no location at all (date_ideas row, place_id null),
  // and a pin can exist that isn't a date idea. This kind is for when the
  // PLACE is the thing you saved — PlaceSheet's "save as date idea" creates
  // the linked date_ideas row so the two stay one thing, never two.
  'date-idea': {
    label: 'Date idea', icon: '♡', color: '--blush',
    fields: [
      { key: 'indoor_outdoor', label: 'Indoor / outdoor', type: 'select', options: ['indoor', 'outdoor', 'either'] },
      { key: 'cost', label: 'Cost', type: 'select', options: ['$', '$$', '$$$', '$$$$'] },
    ],
  },
  // The fallback for anything not listed above, and the default for a new
  // pin nobody has categorised yet.
  place: {
    label: 'Place', icon: '◇', color: '--gold',
    fields: [],
  },
}

/** Whether a pin carries a category: its main one or any of the others. */
export function hasKind(place: { kind: string; kinds?: string[] | null }, kind: string): boolean {
  return place.kind === kind || !!place.kinds?.includes(kind)
}

export function kindSpec(kind: string): KindSpec {
  return PLACE_KINDS[kind] ?? PLACE_KINDS.place
}

// Shared between NearbyTab's local search and the global ⌘K search
// (useSearch.ts) — a query this close to "bathroom" counts as bathroom
// intent, so a saved code surfaces even on a pin categorized as something
// else entirely (a cafe whose bathroom you noted the code for), not only a
// pin actually kind=bathroom.
const BATHROOM_WORDS = ['bathroom', 'restroom', 'toilet', 'washroom', 'wc']
export function isBathroomIntent(q: string): boolean {
  return q.length >= 3 && BATHROOM_WORDS.some(w => w.includes(q) || q.includes(w))
}

// Order used by the kind picker and the filter chips — most-used first,
// 'place' last since it's the "none of these" option.
export const KIND_ORDER = [
  'place', 'restaurant', 'cafe', 'bar', 'date-idea', 'court', 'gym', 'park', 'beach', 'trail',
  'hotel', 'shop', 'bathroom', 'activity',
]
