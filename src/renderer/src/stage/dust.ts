/**
 * The small streaks: they drift on their own, swing to follow each word, and surge with the bass.
 * Painted on one canvas with their own loop, so they keep moving between words and cost little.
 */
const COUNT = 16

export function createDust(host: HTMLElement) {
  const canvas = document.createElement('canvas')
  canvas.className = 'cine-dust'
  const ctx = canvas.getContext('2d')!
  host.append(canvas)
  const bits = Array.from({ length: COUNT }, () => ({ x: Math.random(), y: Math.random(), depth: 0.35 + Math.random() * 0.65 }))
  // Heading now, the heading being turned to, and the burst left over from the last word.
  let hx = 0.87
  let hy = -0.5
  let tx = hx
  let ty = hy
  let kick = 0
  let last = performance.now()
  let id = 0

  const draw = (now: number): void => {
    id = requestAnimationFrame(draw)
    if (now - last < 31) return
    const dt = Math.min(50, now - last) / 1000
    last = now
    const ratio = window.devicePixelRatio || 1
    const W = canvas.clientWidth
    const H = canvas.clientHeight
    if (!W || !H) return
    if (canvas.width !== Math.round(W * ratio)) canvas.width = Math.round(W * ratio)
    if (canvas.height !== Math.round(H * ratio)) canvas.height = Math.round(H * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const beat = Number(host.style.getPropertyValue('--beat')) || 0
    const turn = 1 - Math.exp(-dt / 0.25)
    hx += (tx - hx) * turn
    hy += (ty - hy) * turn
    kick *= Math.exp(-dt / 0.35)
    const length = Math.hypot(hx, hy) || 1
    const ux = hx / length
    const uy = hy / length
    const speed = H * (0.035 + 0.45 * kick + 0.55 * beat)
    ctx.strokeStyle = '#fff'
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(1, H * 0.0013)
    for (const b of bits) {
      b.x = (b.x + (ux * speed * b.depth * dt) / W + 1) % 1
      b.y = (b.y + (uy * speed * b.depth * dt) / H + 1) % 1
      const tail = H * (0.012 + 0.03 * kick + 0.045 * beat) * b.depth
      ctx.globalAlpha = Math.min(0.7, 0.12 + 0.22 * b.depth + 0.3 * beat)
      ctx.beginPath()
      ctx.moveTo(b.x * W, b.y * H)
      ctx.lineTo(b.x * W - ux * tail, b.y * H - uy * tail)
      ctx.stroke()
    }
  }
  id = requestAnimationFrame(draw)

  return {
    /** Turns the streaks the way a word is travelling. */
    push(dx: number, dy: number): void {
      const n = Math.hypot(dx, dy)
      if (n < 0.01) return
      tx = dx / n
      ty = dy / n
      kick = 1
    },
    destroy(): void {
      cancelAnimationFrame(id)
      canvas.remove()
    }
  }
}
