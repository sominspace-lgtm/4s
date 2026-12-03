// Which space is "the household" (2026-12-03). One rule for the whole app:
// the first space somebody else has joined, otherwise your first space. Some
// screens used to take simply the first space, so with an old solo space
// around, Today and the Village could show a different home than the Home tab.
export function pickHousehold<S extends { id: string }>(spaces: S[], members: { space_id: string; status: string }[]): S | null {
  return spaces.find(s => members.some(m => m.space_id === s.id && m.status === 'accepted')) ?? spaces[0] ?? null
}
