import { describe, it, expect } from 'vitest'
import { pickHousehold } from '@/lib/utils/householdSpace'
import { hasKind } from '@/lib/constants/placeKinds'

describe('pickHousehold', () => {
  const spaces = [{ id: 'solo' }, { id: 'ours' }]
  it('prefers the space someone has joined', () => {
    expect(pickHousehold(spaces, [{ space_id: 'solo', status: 'pending' }, { space_id: 'ours', status: 'accepted' }])?.id).toBe('ours')
  })
  it('falls back to the first space, or none', () => {
    expect(pickHousehold(spaces, [])?.id).toBe('solo')
    expect(pickHousehold([], [])).toBeNull()
  })
})

describe('hasKind', () => {
  it('matches any category on a pin, not only the first', () => {
    expect(hasKind({ kind: 'court', kinds: ['court', 'park'] }, 'park')).toBe(true)
    expect(hasKind({ kind: 'court' }, 'park')).toBe(false)
  })
})
