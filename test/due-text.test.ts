import { describe, it, expect } from 'vitest'
import { dueText } from '@/lib/utils/dueText'

const now = new Date(2026, 11, 3, 15, 0) // Thursday

describe('dueText', () => {
  it('names the days close by', () => {
    expect(dueText('2026-12-03', now)).toBe('Today')
    expect(dueText('2026-12-04', now)).toBe('Tomorrow')
    expect(dueText('2026-12-02', now)).toBe('Yesterday')
    expect(dueText('2026-11-30', now)).toBe('3 days late')
    expect(dueText('2026-12-08', now)).toBe('Tuesday')
  })
  it('uses the date further out, with the year only when it differs', () => {
    expect(dueText('2026-12-18', now)).toBe('Dec 18')
    expect(dueText('2027-01-09', now)).toBe('Jan 9, 2027')
  })
})
