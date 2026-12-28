import type { Palette } from '@shared/types'

/**
 * A streak of light circling the screen border, measured from the reference video:
 * counter-clockwise, one lap in about 3.6 s, lighting roughly half of the edge.
 */
const W = 320
const LAP_MS = 3600
const REACH = 30 // how far the bloom spreads inwards, in canvas pixels

interface RGB {
  r: number
  g: number
  b: number
}

const WHITE: RGB = { r: 255, g: 255, b: 255 }

function rgb(hex: string): RGB {
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16)
  }
}

function edgeTint(color: string): RGB {
  const accent = rgb(color)
  return {
    r: Math.round(WHITE.r * 0.58 + accent.r * 0.42),
    g: Math.round(WHITE.g * 0.58 + accent.g * 0.42),
    b: Math.round(WHITE.b * 0.58 + accent.b * 0.42)
  }
}

export interface EdgeLight {
  flare(strength: number): void
  setPalette(palette: Palette): void
}

/** How hard the music is hitting right now, 0 to 1. */
export let beat = 0

export function createEdgeLight(host: HTMLElement): EdgeLight {
  let energy = 0
  let punch = 0
  let speed = 1
  const lit = new Float32Array(512)
  let analyser: AnalyserNode | null = null
  let spectrum = new Float32Array(0)
  let peak = 1e-9
  let loud = 0
  let average = 0
  let level = 0
  let phase = 0
  let lastHit = 0
  let lastAccentChange = Number.NEGATIVE_INFINITY
  let paletteColors: string[] = []
  let activeAccent = ''
  let paletteSignature = ''
  let tintFrom: RGB = WHITE
  let tintTo: RGB = WHITE
  let tintStarted = 0

  const tintAt = (now: number): RGB => {
    const p = Math.min(1, Math.max(0, (now - tintStarted) / 650))
    const eased = p * p * (3 - 2 * p)
    return {
      r: Math.round(tintFrom.r + (tintTo.r - tintFrom.r) * eased),
      g: Math.round(tintFrom.g + (tintTo.g - tintFrom.g) * eased),
      b: Math.round(tintFrom.b + (tintTo.b - tintFrom.b) * eased)
    }
  }

  const setAccent = (color: string, now: number): void => {
    tintFrom = tintAt(now)
    tintTo = edgeTint(color)
    tintStarted = now
    activeAccent = color
    document.documentElement.style.setProperty('--cine-accent', color)
  }

  const chooseAccent = (now: number, strength: number): void => {
    if (now - lastAccentChange < 700 || !paletteColors.length) return
    const choices = paletteColors.filter((color) => color !== activeAccent)
    const color = choices[Math.floor(Math.random() * choices.length)] ?? paletteColors[0]!
    setAccent(color, now)
    lastAccentChange = now
    const blur = 1.3 + Math.min(1, strength) * 2.4 + Math.random() * 0.5
    document.documentElement.style.setProperty('--cine-blur', `${blur.toFixed(2)}vh`)
  }

  ;(window as unknown as { startListening: () => Promise<string> }).startListening = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true })
      stream.getVideoTracks().forEach((track) => track.stop())
      const audio = new AudioContext()
      await audio.resume()
      const node = audio.createAnalyser()
      node.fftSize = 1024
      node.smoothingTimeConstant = 0.35
      // Analysed only: never connected to the speakers, and nothing is recorded.
      audio.createMediaStreamSource(stream).connect(node)
      spectrum = new Float32Array(node.frequencyBinCount)
      analyser = node
      return 'listening'
    } catch (error) {
      return `failed ${String(error)}`
    }
  }
  const hear = (now: number): void => {
    if (!analyser) return
    analyser.getFloatFrequencyData(spectrum)
    // Bins 1-6 are roughly 45-300 Hz: kick and bass. Decibels back to amplitude.
    let amp = 0
    for (let i = 1; i <= 6; i++) amp += 10 ** (spectrum[i]! / 20)
    peak = Math.max(amp, peak * 0.996, 1e-4)
    const now01 = amp / peak
    loud += (now01 - loud) * 0.35
    if (amp > average * 1.3 && now01 > 0.45 && now - lastHit > 130) {
      energy = Math.max(energy, now01)
      lastHit = now
      chooseAccent(now, now01)
    }
    average += (amp - average) * 0.1
    level = loud
  }
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  host.append(canvas)
  let image: ImageData
  // Only the border pixels are repainted: their index, place around the edge (0..1) and falloff.
  let pixels: { i: number; near: { s: number; d: number }[] }[] = []
  let H = 0

  const build = (): void => {
    H = Math.max(2 * REACH, Math.round((W * window.innerHeight) / Math.max(1, window.innerWidth)))
    canvas.width = W
    canvas.height = H
    image = ctx.createImageData(W, H)
    pixels = []
    const around = 2 * (W + H)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const around = 2 * (W + H)
        // Clockwise from the top-left corner: top, right, bottom, left.
        const near = [
          { s: x / around, d: y },
          { s: (W + y) / around, d: W - 1 - x },
          { s: (W + H + (W - x)) / around, d: H - 1 - y },
          { s: (2 * W + H + (H - y)) / around, d: x }
        ].filter((edge) => edge.d < REACH)
        if (!near.length) continue
        const i = (y * W + x) * 4
        image.data.set([236, 243, 255], i)
        pixels.push({ i, near })
      }
    }
  }

  let last = 0
  let cost = 0
  const draw = (now: number): void => {
    requestAnimationFrame(draw)
    if (document.body.dataset.mode !== 'lock' || now - last < 31) return
    const dt = Math.min(50, now - last)
    last = now
    hear(now)
    energy *= Math.exp(-dt / 260)
    // Ease towards each hit and each change of pace, so nothing jumps.
    punch += (energy - punch) * (1 - Math.exp(-dt / 40))
    // Pace follows the bass directly: a crawl when it is quiet, a sprint on heavy hits.
    const target = analyser ? 0.2 + 2.2 * level ** 3 + 2.6 * punch : 1 + 2 * punch
    speed += (target - speed) * (1 - Math.exp(-dt / 130))
    phase = (phase + (dt / LAP_MS) * speed) % 1
    const head = 1 - phase
    // A short streak; only it lights up, and its glow rises and falls with the bass.
    const half = 0.1 + 0.05 * punch
    const strength = Math.min(1, 0.3 + 0.45 * level + 0.5 * punch)
    for (let i = 0; i < 512; i++) {
      let gap = Math.abs(i / 512 - head)
      if (gap > 0.5) gap = 1 - gap
      const k = Math.max(0, 1 - gap / half)
      lit[i] = strength * k * k * (3 - 2 * k)
    }
    const falls = Array.from({ length: REACH }, (_, d) =>
      // A soft core and a long tail that reaches zero smoothly: no visible step anywhere.
      Math.min(1, 0.75 * Math.exp(-((d / (2 + 2 * punch)) ** 2)) + (0.45 + 0.35 * punch) * Math.exp(-d / (5 + 6 * punch))) *
      (1 - d / REACH) ** 2
    )
    const tint = tintAt(now)
    for (const p of pixels) {
      let dark = 1
      for (const edge of p.near) dark *= 1 - falls[edge.d]! * lit[(edge.s * 511) | 0]!
      image.data[p.i] = tint.r
      image.data[p.i + 1] = tint.g
      image.data[p.i + 2] = tint.b
      image.data[p.i + 3] = 255 * (1 - dark)
    }
    ctx.putImageData(image, 0, 0)
    beat = Math.min(1, 0.9 * punch + 0.25 * level * level)
    cost += (performance.now() - now - cost) * 0.1
    // The lyrics pulse with the same beat.
    document.querySelector<HTMLElement>('.cine')?.style.setProperty('--beat', Math.min(1, 0.85 * punch + 0.5 * level).toFixed(2))
  }

  window.addEventListener('resize', build)
  build()
  requestAnimationFrame(draw)
  return {
    flare(strength) {
      // Lyric emphasis is the stand-in for bass hits when audio analysis is unavailable.
      if (!analyser) {
        energy = Math.max(energy, strength)
        if (strength > 0.5) chooseAccent(performance.now(), strength)
      }
    },
    setPalette(palette) {
      const colors = [palette.lyric, palette.highlight]
      const signature = colors.join('|')
      if (signature === paletteSignature) return
      paletteSignature = signature
      paletteColors = [...new Set(colors)]
      const now = performance.now()
      setAccent(palette.lyric, now)
      lastAccentChange = now
      document.documentElement.style.setProperty('--cine-blur', '2.2vh')
    }
  }
}
