import { describe, it, expect, vi } from 'vitest'
import { saved, didFail } from '@/lib/ui/saveError'

describe('saved', () => {
  it('is true for a write that worked', async () => {
    expect(await saved(Promise.resolve({ error: null }), 'save')).toBe(true)
  })
  it('is false for an error or a thrown request', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await saved(Promise.resolve({ error: { message: 'nope' } }), 'save')).toBe(false)
    expect(await saved(Promise.reject(new Error('offline')), 'save')).toBe(false)
    quiet.mockRestore()
  })
})

describe('didFail', () => {
  it('reads false and { error } as failed, anything else as fine', () => {
    expect(didFail(false)).toBe(true)
    expect(didFail({ error: 'x' })).toBe(true)
    expect(didFail({ error: null })).toBe(false)
    expect(didFail(undefined)).toBe(false)
  })
})
