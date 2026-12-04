'use client'

import { useEffect, useState } from 'react'
import { SAVE_ERROR_EVENT } from '@/lib/ui/saveError'

// "That didn't save" (2026-12-03). See lib/ui/saveError.ts.
export default function SaveErrorToast() {
  const [item, setItem] = useState<{ text: string; key: number } | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    function on(e: Event) {
      if (timer) clearTimeout(timer)
      setItem({ text: (e as CustomEvent<string>).detail, key: Date.now() })
      timer = setTimeout(() => setItem(null), 7000)
    }
    window.addEventListener(SAVE_ERROR_EVENT, on)
    return () => { window.removeEventListener(SAVE_ERROR_EVENT, on); if (timer) clearTimeout(timer) }
  }, [])
  if (!item) return null
  return (
    <div role="alert" style={{
      position: 'fixed', left: '50%', transform: 'translateX(-50%)', zIndex: 901,
      bottom: 'calc(146px + env(safe-area-inset-bottom, 0px))', width: 'min(420px, calc(100vw - 32px))',
      display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.55rem 0.6rem 0.55rem 1rem',
      background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--rose)', borderRadius: 12,
      boxShadow: '0 12px 30px -10px rgba(0,0,0,0.45)', fontFamily: 'var(--font-body)',
    }}>
      <span style={{ flex: 1, fontSize: '0.86rem' }}>{item.text} Check your connection and try again.</span>
      <button onClick={() => setItem(null)} aria-label="Dismiss" className="press" style={{ minWidth: 40, minHeight: 40, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}>✕</button>
    </div>
  )
}
