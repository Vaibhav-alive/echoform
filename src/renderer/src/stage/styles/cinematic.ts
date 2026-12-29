import type { ShowOn } from '@shared/types'
import { inlineIconHtml } from '../icons/resolve'
import { createDust } from '../dust'
import { activeWordIndex, type LyricsModel } from '../model'
import { setStyle } from '../style-cache'
import { hashSigned, clamp, easeOutCubic, lerp } from '../util'
import { escapeHtml } from './common'
import type { StageStyle } from './types'

const POP_MS = 150
const EXIT_MS = 420
/** How many upcoming words wait in the background. */
const AHEAD = 6
const MOVE_MS = 300
type Spot = { x: number; y: number; rest: number; dx: number; dy: number; depth: number; born: number }
const between = (a: number, b: number): number => a + Math.random() * (b - a)

/** A random place, as far as possible from the words already up (best of a few tries). */
function place(taken: Spot[], born: number): Spot {
  let x = 0.5
  let y = 0.55
  let room = -1
  for (let k = 0; k < 14; k++) {
    const px = between(0.09, 0.91)
    const py = between(0.28, 0.9)
    const near = Math.min(9, ...taken.map((o) => Math.hypot((px - o.x) * 1.3, (py - o.y) * 1.6)))
    if (near > room && Math.hypot((px - 0.5) * 1.3, (py - 0.6) * 2.2) > 0.3) {
      room = near
      x = px
      y = py
    }
  }
  const angle = between(0, Math.PI * 2)
  // From any side, and from far behind or close in front.
  const depth = Math.random() < 0.5 ? between(0.15, 0.6) : between(1.5, 2.8)
  return { x, y, rest: between(0.52, 0.74), dx: Math.cos(angle), dy: Math.sin(angle), depth, born }
}

/** Words wait all over the screen; the one being sung lights up in place, over blurred album art. */
export function createCinematic(): StageStyle {
  let host: HTMLDivElement | null = null
  let model: LyricsModel | null = null
  let mode: ShowOn = 'lock'
  let art: HTMLDivElement
  let dust: ReturnType<typeof createDust> | null = null
  let pushed = -1
  let ghost: HTMLDivElement
  const spots = new Map<number, Spot>()
  const nodes = new Map<number, HTMLDivElement>()
  const clear = (): void => {
    nodes.forEach((n) => n.remove())
    nodes.clear()
    spots.clear()
  }

  return {
    mount(root) {
      host = document.createElement('div')
      host.className = 'stage-layer cine'
      art = document.createElement('div')
      art.className = 'cine-art'
      const shade = document.createElement('div')
      shade.className = 'stage-layer cine-shade'
      ghost = document.createElement('div')
      ghost.className = 'cine-ghost'
      host.append(art, shade, ghost)
      dust = createDust(host)
      root.append(host)
    },
    setLyrics(next) {
      clear()
      model = next
    },
    setPalette() {},
    setMode(next) {
      mode = next
      // The desktop overlay keeps the wallpaper visible.
      host?.classList.toggle('cine-overlay', next === 'always')
    },
    frame({ songMs: t, wallMs, width: W, height: H }) {
      if (!host) return false
      setStyle(art, 'transform', `translate(${(Math.sin(wallMs / 7000) * 3).toFixed(2)}%, ${(Math.cos(wallMs / 9000) * 3).toFixed(2)}%) scale(1.25)`)
      const words = model?.words ?? []
      const c = model ? activeWordIndex(model, t) : -1
      if (!words.length || (c < 0 && t < words[0]!.start - 3000)) {
        clear()
        return false
      }
      const since = c < 0 ? 10_000 : t - words[c]!.start
      const size = Math.min(H * 0.17, W * 0.108)
      const sungNow = c >= 0 ? words[c]!.text : ''
      if (ghost.textContent !== sungNow) ghost.textContent = sungNow
      setStyle(ghost, 'font-size', `${(size * 2.6).toFixed(0)}px`)
      setStyle(ghost, 'top', `${(H * 0.58).toFixed(0)}px`)
      const keep = new Set<number>()
      const moved = c >= 0 && c !== pushed
      const shown = new Set<string>()
      const first = nodes.size === 0
      let moving = false
      for (let i = Math.max(0, c - 1); i <= Math.min(words.length - 1, Math.max(0, c) + AHEAD); i++) {
        const gone = c >= 0 && i < c
        const now = i === c
        // A word already waiting is not shown a second time.
        const key = words[i]!.text.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '')
        if (!gone && !now && shown.has(key)) continue
        if (!gone) shown.add(key)
        let n = nodes.get(i)
        let spot = spots.get(i)
        if (!n || !spot) {
          spot = place([...spots.values()], first ? -1e9 : wallMs)
          n = document.createElement('div')
          n.className = 'cine-word'
          n.innerHTML = `<span style="text-align:center;line-height:1.05">${wrapLong(words[i]!.text)}${inlineIconHtml(words[i]!.text)}</span>`
          host.append(n)
          nodes.set(i, n)
          spots.set(i, spot)
        }
        keep.add(i)
        const born = clamp((wallMs - spot.born) / 460)
        const p = easeOutCubic(born)
        if (born < 1) moving = true
        const far = clamp((i - Math.max(c, 0)) / AHEAD)
        let x = W * spot.x + spot.dx * W * 0.3 * (1 - p)
        let y = H * spot.y + spot.dy * H * 0.3 * (1 - p)
        let stretch = lerp(spot.depth, 1, p)
        let grown = spot.rest * lerp(1, 0.7, far)
        let opacity = lerp(0.62, 0.22, far) * p
        let blur = size * (0.008 + 0.045 * far + 0.2 * (1 - p))
        if (now) {
          // The sung word travels from its place to the centre, turning capital and large.
          const m = easeOutCubic(clamp(since / MOVE_MS))
          grown = lerp(spot.rest, 1.05, m)
          opacity = 1
          stretch = 1
          x = lerp(W * spot.x, W / 2, m)
          y = lerp(H * spot.y, H * 0.6, m)
          blur = size * 0.2 * (1 - clamp(since / 340))
        } else if (gone) {
          // Then it rushes past the camera with streaks, as in the first cinematic.
          const q = clamp(since / EXIT_MS)
          x = W / 2
          y = H * 0.6 + H * 0.34 * q
          stretch = 1 + 3 * q
          grown = 1.05
          opacity = 1 - q * q
          blur = size * 0.3 * q
        }
        n.classList.toggle('now', now || gone)
        n.classList.toggle('cine-tinted', (hashSigned(i + 313) + 1) / 2 < 0.34)
        n.toggleAttribute('data-style-focus', now)
        setStyle(n, 'text-shadow', gone ? '0 .22em .14em #fff6' : '')
        // One font size per word and growth by scaling, so big text is not laid out again every frame.
        setStyle(n, 'font-size', `${(size * 1.05).toFixed(0)}px`)
        const width = n.offsetWidth || 1
        const wanted = grown / 1.05
        const scale = wanted * Math.min(1, (W * 0.75) / Math.max(1, width * wanted))
        const half = (width * scale) / 2
        x = clamp(x, half, Math.max(half, W - half))
        setStyle(n, 'z-index', now ? '3' : '1')
        setStyle(n, 'transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${(scale * stretch).toFixed(3)})`)
        setStyle(n, 'opacity', opacity.toFixed(2))
        // Large blurs are the costliest part: cap them and change them in steps.
        const soft = Math.min(8, Math.round(blur / 2) * 2)
        setStyle(n, 'filter', soft ? `blur(${soft}px)` : 'none')
      }
      // The streaks head the way the new word is going: from its spot to the middle.
      const at = spots.get(c)
      if (moved && at) {
        dust?.push(0.5 - at.x, 0.6 - at.y)
        pushed = c
      }
      for (const [i, n] of nodes) {
        if (!keep.has(i)) {
          n.remove()
          nodes.delete(i)
          spots.delete(i)
        }
      }
      return since < EXIT_MS + 40 || moving
    },
    destroy() {
      clear()
      dust?.destroy()
      dust = null
      host?.remove()
      host = null
    }
  }
}

/** Breaks a long hyphenated chain ("la-la-la-...") into short lines. */
function wrapLong(word: string): string {
  const lines = ['']
  for (const piece of word.match(/[^-]+-*|-+/g) ?? [word]) {
    if (lines.at(-1) && lines.at(-1)!.length + piece.length > 14) lines.push('')
    lines[lines.length - 1] += piece
  }
  return lines.map(escapeHtml).join('<br>')
}
