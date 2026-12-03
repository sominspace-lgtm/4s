import { describe, it, expect } from 'vitest'
import { orderBy, moveId, todayLayout, startPage } from '@/lib/utils/arrange'

const same = (s: string) => s

describe('orderBy', () => {
  it('leaves the defaults alone when nothing is saved', () => {
    expect(orderBy(['a', 'b', 'c'], undefined, same)).toEqual(['a', 'b', 'c'])
  })
  it('follows the saved order and drops ids that no longer exist', () => {
    expect(orderBy(['a', 'b', 'c'], ['c', 'gone', 'a', 'b'], same)).toEqual(['c', 'a', 'b'])
  })
  it('puts a new item after its default neighbour', () => {
    expect(orderBy(['a', 'b', 'new', 'c'], ['c', 'b', 'a'], same)).toEqual(['c', 'b', 'new', 'a'])
    expect(orderBy(['new', 'a', 'b'], ['b', 'a'], same)).toEqual(['new', 'b', 'a'])
  })
})

describe('moveId', () => {
  it('swaps with the neighbour and stops at the ends', () => {
    expect(moveId(['a', 'b'], 'b', -1)).toEqual(['b', 'a'])
    expect(moveId(['a', 'b'], 'a', -1)).toEqual(['a', 'b'])
  })
})

describe('todayLayout', () => {
  it('splits at the More line', () => {
    const { top, more } = todayLayout({})
    expect(top[0]).toBe('next')
    expect(more).toContain('calendar')
  })
  it('lets a block move above the line and be hidden', () => {
    const { top, more } = todayLayout({ today: ['calendar', 'next', 'more'], todayHidden: ['good', 'next'] })
    expect(top[0]).toBe('calendar')
    expect(top).toContain('next')
    expect(top).not.toContain('good')
    expect(more).not.toContain('calendar')
  })
})

describe('startPage', () => {
  const groups = [{ id: 'home', members: ['home', 'kitchen'] }, { id: 'me', members: ['me', 'tasks'] }]
  it('defaults to Today', () => expect(startPage({}, groups)).toBe('brief'))
  it('opens the first page of the chosen place', () => {
    expect(startPage({ start: 'home', pages: { home: ['kitchen', 'home'] } }, groups)).toBe('kitchen')
    expect(startPage({ start: 'me' }, groups)).toBe('me')
  })
})
