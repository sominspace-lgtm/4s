'use client'

import { memo } from 'react'
import type { Celestial as CelestialData } from '@/lib/village/sky'

/**
 * The sun, or the moon with tonight's actual phase.
 *
 * Round 4 (2026-08-27) — both were previously a flat circle at low opacity
 * (var(--amber)/var(--text) at ~0.3), which read as a dull grey or amber
 * dot rather than an actual sun or moon ("make the moon and sun pretty").
 * Real radial gradients + a warmer/cooler fixed palette (same reasoning
 * WALL/ROOF/TRIM in shapes.tsx already established — a sun's warmth and a
 * moon's pale glow aren't themeable any more than a cat's coat is) plus a
 * soft multi-layer glow instead of one faint halo ring.
 *
 * The shadow is still a second circle filled with the sky colour rather
 * than a mask — masks don't inherit `color-mix` custom properties reliably
 * across themes, and a crescent is two circles anyway.
 */
// React.memo (round 51, 2026-12-03) — see Ambient.tsx's note; `c` only
// changes on a real sky tick, not on every cast beat.
function Celestial({ c }: { c: CelestialData }) {
  const r = c.body === 'sun' ? 15 : 12

  if (c.body === 'sun') {
    // Real pixel-art sprite (round 18, 2026-08-27, the user's own
    // village-matching-expansion-pack nature-sky sheet — "update all
    // elements with the file i sent (like the sun)") — replaces the
    // gradient-drawn disc from round 4. The layered blur glow stays: it's
    // real atmosphere a flat sprite can't provide on its own, same
    // reasoning as every other light source's glow in this scene.
    const sunSize = r * 2.9
    return (
      <g className="village-fade" pointerEvents="none">
        <circle cx={c.x} cy={c.y} r={r + 20} fill="#FFD874" opacity={0.14} filter="url(#vglow)" />
        <circle cx={c.x} cy={c.y} r={r + 11} fill="#FFD874" opacity={0.24} filter="url(#vglow)" />
        <image href="/village-assets/sun.png" x={c.x - sunSize / 2} y={c.y - sunSize / 2} width={sunSize} height={sunSize}
          style={{ imageRendering: 'pixelated' }} />
      </g>
    )
  }

  // Shadow offset: none at new moon, fully clear of the disc at full. Sits on
  // the left while waxing and the right while waning.
  const offset = r * (1 - Math.cos(2 * Math.PI * c.phase))
  const dir = c.phase < 0.5 ? -1 : 1

  return (
    <g className="village-fade" pointerEvents="none">
      <defs>
        {/* Flattened from 3 soft-blended stops to 2 with a crisper break
            (round 18, 2026-08-27, "everything should be same style" — the
            sun switched to a real flat pixel-art sprite this round, and
            the moon's own smooth photoreal shading was the next most
            obvious mismatch against it with no sprite available to
            replace it outright). */}
        <radialGradient id="vmoon" cx="38%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#F5F1E4" />
          <stop offset="65%" stopColor="#F5F1E4" />
          <stop offset="100%" stopColor="#D6D2C8" />
        </radialGradient>
      </defs>
      <circle cx={c.x} cy={c.y} r={r + 15} fill="#D8DCF2" opacity={0.22} filter="url(#vglow)" />
      <circle cx={c.x} cy={c.y} r={r + 8} fill="#E9E9F6" opacity={0.32} filter="url(#vglow)" />
      <circle cx={c.x} cy={c.y} r={r} fill="url(#vmoon)" />
      {/* A couple of faint, fixed "craters" — pure texture, not a real
          lunar map — so the disc doesn't read as a flat painted circle. */}
      <circle cx={c.x - r * 0.28} cy={c.y + r * 0.15} r={r * 0.18} fill="#C9C6D8" opacity={0.35} />
      <circle cx={c.x + r * 0.15} cy={c.y - r * 0.35} r={r * 0.12} fill="#C9C6D8" opacity={0.3} />
      {/* Bites the disc back down to the current phase. Drawn last, so it
          correctly covers the gradient/craters/highlight at every phase
          including new moon (no highlight left floating on a "dark" moon). */}
      <circle cx={c.x + offset * dir} cy={c.y} r={r} fill="url(#vsky)" />
    </g>
  )
}

export default memo(Celestial)
