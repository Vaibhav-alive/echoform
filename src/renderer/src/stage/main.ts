import { showStatus } from './status-pill'
import { tighten } from './tighten'
import { STYLE_LABELS } from '@shared/types'
import { activeWordIndex } from './model'
import '../css/stage.css'
import { DEFAULT_PALETTE } from '@shared/palette-defaults'
import type { StageState } from '@shared/ipc'
import { sceneArea, type Rect, type SceneLayout } from '@shared/screens'
import type { Palette, ShowOn, StyleId } from '@shared/types'
import { createEdgeLight } from './edge-light'
import { createCover } from './cover'
import { createDisplaySwitch, createFontPicker } from './extras'
import { createMiniPlayer } from './mini-player'
import { SongClock } from './clock'
import { LockClock } from './lock-clock'
import { buildModel, msUntilNextWord, type LyricsModel } from './model'
import { createStyle } from './styles/registry'
import type { StageStyle } from './styles/types'

const api = window.lyricsApp.stage
const root = document.getElementById('stage')!
const clock = new SongClock()
const lockClock = new LockClock(document.body)

const cover = createCover(document.body)
const mini = createMiniPlayer(api)
let playingSong = ''
const edge = document.createElement('div')
edge.className = 'edge'
document.body.append(edge)
const edgeLight = createEdgeLight(edge)
const flare = edgeLight.flare
let litWord = -1
let style: StageStyle | null = null
let styleId: StyleId | null = null
let model: LyricsModel | null = null
let lyricsSignature = ''
let palette: Palette = { ...DEFAULT_PALETTE }
let mode: ShowOn = 'lock'
let snapshotMode = false
let loopRunning = false
let pendingState: StageState | null = null
/** Set with "Both Displays": every display, and which one this window covers. */
let layout: SceneLayout | null = null
/** With "Both Displays": the stage's rectangle among the displays (the whole scene, or the main display). */
let scene: Rect | null = null
/** With "Both Displays": a style that does not span shows on the main display only. */
let waiting = false

// Text is measured on a canvas, so the bundled font must be ready before the first layout.l̥
const fontsReady = Promise.all([
  document.fonts.load('700 100px "Inter Variable"'),
  document.fonts.load('600 100px "Inter Variable"')
]).then(
  () => undefined,
  () => undefined
)

function signature(state: StageState): string {
  const l = state.lyrics
  if (!l) return `${state.track?.key ?? ''}|none`
  const last = l.lines.at(-1)
  return `${state.track?.key ?? ''}|${l.lines.length}|${l.lines[0]?.start ?? 0}|${last?.end ?? 0}|${l.wordTiming}`
}

function applyPaletteVars(p: Palette): void {
  const s = document.documentElement.style
  s.setProperty('--lyric', p.lyric)
  s.setProperty('--highlight', p.highlight)
  s.setProperty('--highlight-text', p.highlightText)
  s.setProperty('--secondary', p.secondary)
}

let styleTransitionPending = false
let pendingTransitionState: StageState | null = null

function transitionFocus(): { x: string; y: string } {
  const focus = root.querySelector<HTMLElement>('[data-style-focus]')
  const rect = focus?.getBoundingClientRect()
  if (!rect) return { x: '50%', y: '60%' }
  return {
    x: `${Math.min(95, Math.max(5, ((rect.left + rect.width / 2) / window.innerWidth) * 100))}%`,
    y: `${Math.min(95, Math.max(5, ((rect.top + rect.height / 2) / window.innerHeight) * 100))}%`
  }
}

function finishStyleTransition(): void {
  styleTransitionPending = false
  document.documentElement.style.removeProperty('--style-focus-x')
  document.documentElement.style.removeProperty('--style-focus-y')
  delete document.documentElement.dataset.styleTransition
  const state = pendingTransitionState
  pendingTransitionState = null
  if (state) applyState(state)
}

let trackId = ''
let userOffset = 0
function songShift(): number {
  return Number(localStorage.getItem(`shift:${trackId}`)) || 0
}
function applySongShift(): void {
  const shift = songShift()
  clock.setOffset(userOffset + 250 + shift)
  dock.querySelector('small')!.textContent = `${userOffset} ms` + (shift ? ` · song ${shift > 0 ? '+' : ''}${shift}` : '')
}

function applyState(state: StageState): void {
  if (styleTransitionPending) {
    pendingTransitionState = state
    return
  }

  const styleChanged = style !== null && state.config.style !== styleId
  const canTransition =
    styleChanged &&
    !snapshotMode &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    typeof document.startViewTransition === 'function' &&
    CSS.supports('clip-path', 'circle(0px at 50% 60%)')

  if (!canTransition) {
    applyStateNow(state)
    return
  }

  const focus = transitionFocus()
  document.documentElement.style.setProperty('--style-focus-x', focus.x)
  document.documentElement.style.setProperty('--style-focus-y', focus.y)
  document.documentElement.dataset.styleTransition = state.config.style
  styleTransitionPending = true
  const transition = document.startViewTransition(() => {
    applyStateNow(state)
    const wallMs = performance.now()
    render(clock.now(wallMs, Date.now()), wallMs)
  })
  void transition.updateCallbackDone.catch((error: unknown) => console.error('Could not update lyrics style', error))
  void transition.finished.then(finishStyleTransition, finishStyleTransition)
}

function applyStateNow(state: StageState): void {
  mode = state.config.mode
  document.body.dataset.mode = mode
  document.body.dataset.style = state.config.style
  lockClock.setVisible(mode === 'lock')
  palette = state.config.palette
  layout = state.config.screens ?? null
  applyPaletteVars(palette)
  document.documentElement.style.setProperty('--art', state.config.art ? `url("${state.config.art}")` : 'none')
  edgeLight.setPalette(
    state.config.style === 'cinematic' ? (state.config.coverPalette ?? state.config.palette) : state.config.palette
  )
  cover.setTrack(state.track)
  showStatus(state.config.status, state.track)
  mini.setTrack(state.track)
  // A new song fades in instead of popping.
  const song = state.track ? state.track.title + '|' + state.track.artist : ''
  if (song !== playingSong) {
    playingSong = song
    root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: 'ease-out' })
  }
  dock.querySelector('b')!.textContent = STYLE_LABELS[state.config.style]
  dock.querySelector('small')!.textContent = `${state.config.offsetMs} ms`
  // Words ran ahead of the singing, so they are held back by this much before the user's own offset.
  trackId = state.track ? `${state.track.title}|${state.track.artist}` : ''
  userOffset = state.config.offsetMs
  applySongShift()

  const sig = signature(state)
  const lyricsChanged = sig !== lyricsSignature
  if (lyricsChanged) {
    lyricsSignature = sig
    model = state.lyrics ? buildModel(tighten(state.lyrics)) : null
  }

  if (state.config.style !== styleId || !style) {
    style?.destroy()
    style = createStyle(state.config.style)
    styleId = state.config.style
    style.mount(root)
    style.setLyrics(model)
  } else if (lyricsChanged) {
    style.setLyrics(model)
  }
  style.setMode(mode)
  style.setPalette(palette)
  placeStage()
  startLoop()
}

/**
 * Frames per second: full rate only while a word is popping in; the slow ambient drift
 * looks the same at a lower rate and costs a fraction of the power. The desktop overlay
 * is capped lower because Windows composites transparent full-screen windows expensively.
 */
const FRAME_RATE: Record<ShowOn, { busy: number; idle: number }> = {
  lock: { busy: 30, idle: 20 },
  always: { busy: 30, idle: 15 }
}

/**
 * "Both Displays": a style that spans gets one scene across every display (in the band they
 * can all show), moved so this window shows its own display's part. Any other style stays
 * on the main display; the other displays keep only their clock.
 */
function placeStage(): void {
  const own = layout?.rects[layout.index]
  waiting = !!layout && !style?.spans && layout.index !== layout.primary
  scene = !layout || !own ? null : style?.spans ? sceneArea(layout.rects) : own
  root.style.left = scene && own ? `${scene.x - own.x}px` : ''
  root.style.top = scene && own ? `${scene.y - own.y}px` : ''
  root.style.width = scene ? `${scene.width}px` : ''
  root.style.height = scene ? `${scene.height}px` : ''
  root.style.visibility = waiting ? 'hidden' : ''
}

/** Each display's part of a spanning stage (clipped to the band they share), or null. */
function displaysOnStage(): Rect[] | null {
  if (!layout || !scene || !style?.spans || layout.rects.length < 2) return null
  const area = scene
  return layout.rects.map((r) => {
    const top = Math.max(r.y, area.y)
    const bottom = Math.min(r.y + r.height, area.y + area.height)
    const left = Math.max(r.x, area.x)
    const right = Math.min(r.x + r.width, area.x + area.width)
    return { x: left - area.x, y: top - area.y, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }
  })
}

function render(songMs: number, wallMs: number): boolean {
  if (waiting) {
    if (mode === 'lock') lockClock.update(Date.now())
  const word = model ? activeWordIndex(model, songMs) : -1
  if (word !== litWord) {
    litWord = word
    const w = model?.words[word]
    if (w) {
      const held = (w.end - w.start - 280) / 600
      const pause = (w.start - (model!.words[word - 1]?.end ?? 0) - 250) / 900
      flare(Math.min(1, Math.max(0, held, pause, w.text.includes('!') ? 1 : 0)))
    }
    if (word >= 0) edge.animate([{ opacity: 1 }, { opacity: 0.86 }], { duration: 600, easing: 'cubic-bezier(.2,.7,.2,1)' })
  }
    return false
  }
  const width = scene?.width ?? window.innerWidth
  const height = scene?.height ?? window.innerHeight
  const busy = style?.frame({ songMs, wallMs, width, height, displays: displaysOnStage() }) ?? false
  if (mode === 'lock') lockClock.update(Date.now())
  mini.tick(songMs)
  const covered = cover.update(model, songMs)
  root.style.opacity = covered && mode === 'lock' ? '0' : ''
  document.body.classList.toggle('lyrics-on', !covered && !!model?.words.length)
  return busy
}

function loop(): void {
  if (snapshotMode) {
    loopRunning = false
    return
  }
  const started = performance.now()
  const songMs = clock.now(started, Date.now())
  const busy = render(songMs, started)
  const fps = FRAME_RATE[mode][busy ? 'busy' : 'idle']
  if (fps >= 60) {
    requestAnimationFrame(loop)
    return
  }
  // Wait out most of the frame budget, then align the next frame to vsync — but never
  // sleep through the start of the next word, or it would light up a frame late.
  let wait = 1000 / fps - (performance.now() - started) - 8
  if (model && clock.playing) wait = Math.min(wait, msUntilNextWord(model, songMs) - 12)
  setTimeout(() => requestAnimationFrame(loop), Math.max(0, wait))
}

function startLoop(): void {
  if (loopRunning || snapshotMode) return
  loopRunning = true
  requestAnimationFrame(loop)
}

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()))

api.onState((state) => {
  pendingState = state
  void fontsReady.then(() => {
    if (!pendingState) return
    const s = pendingState
    pendingState = null
    applyState(s)
  })
})

api.onAnchor((anchor) => {
  clock.setAnchor(anchor, performance.now(), Date.now())
  startLoop()
})

api.onSnapshot((req) => {
  snapshotMode = true
  void fontsReady.then(async () => {
    if (pendingState) {
      applyState(pendingState)
      pendingState = null
    }
    await style?.ready?.()
    render(req.songMs, req.wallMs)
    await nextFrame()
    await nextFrame()
    api.snapshotDone(req.id)
  })
})

// Lock mode: the mouse reveals a control bar. Esc, other keys, or a click elsewhere close the screen.
const dock = document.createElement('div')
dock.className = 'dock'
dock.innerHTML =
  '<button data-s="-1" title="Previous style (←)">‹</button><b></b><button data-s="1" title="Next style (→)">›</button><i></i>' +
  '<button data-o="-1" title="Words earlier">−</button><small></small><button data-o="1" title="Words later">+</button><i></i><button data-x title="Close (Esc)">✕</button>'
document.body.append(dock)
const refreshDisplays = createDisplaySwitch(dock, api)
createFontPicker(() => {
  style?.setLyrics(model)
  startLoop()
})
let dockTimer = 0
function showDock(): void {
  if (!document.body.classList.contains('controls')) refreshDisplays()
  document.body.classList.add('controls')
  clearTimeout(dockTimer)
  dockTimer = window.setTimeout(() => {
    if (dock.matches(':hover') || document.querySelector('.menu')) showDock()
    else document.body.classList.remove('controls')
  }, 2500)
}
dock.addEventListener('click', (e) => {
  const d = (e.target as HTMLElement).closest('button')?.dataset
  if (!d) return
  if (d.x !== undefined) api.dismiss({ kind: 'escape', detail: 'close button' })
  else api.control(d.s ? { style: Number(d.s) } : { offset: Number(d.o) })
  showDock()
})
let pointer = ''
window.addEventListener('mousemove', (e) => {
  const at = `${e.screenX},${e.screenY}`
  if (mode === 'lock' && pointer && at !== pointer) showDock()
  pointer = at
})
window.addEventListener('keydown', (e) => {
  if (mode !== 'lock') return
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    api.control({ style: e.key === 'ArrowRight' ? 1 : -1 })
    showDock()
  } else if (e.key.toLowerCase() === 't' && model) {
    // Compare the moment of the key press (less reaction time) with the nearest phrase start.
    const heard = clock.now(performance.now(), Date.now()) - 150
    const starts = model.words.filter((w, i) => w.start - (model!.words[i - 1]?.end ?? -1000) > 300)
    const gaps = starts.map((w) => heard - w.start).sort((a, b) => Math.abs(a) - Math.abs(b))
    if (gaps[0] !== undefined && Math.abs(gaps[0]) < 2000) api.control({ shift: gaps[0] })
    showDock()
  } else if (e.key === '0') {
    api.control({ shift: -parseInt(dock.querySelector('small')!.textContent ?? '0', 10) || 0 })
    showDock()
  } else if (e.key === '[' || e.key === ']') {
    // This song only: [ shows words sooner, ] later. Remembered for next time.
    const next = Math.max(-2000, Math.min(2000, songShift() + (e.key === '[' ? -100 : 100)))
    localStorage.setItem(`shift:${trackId}`, String(next))
    applySongShift()
    showDock()
  } else if (e.key === 'Escape') api.dismiss({ kind: 'escape', detail: 'Esc' })
  // Ctrl/Alt are left alone so that Ctrl+Alt+S does not close the screen.
  else if (!e.ctrlKey && !e.altKey) api.dismiss({ kind: 'input', detail: `keydown key=${e.key}` })
})
for (const type of ['mousedown', 'wheel', 'touchstart'] as const) {
  window.addEventListener(
    type,
    (e) => {
      if (mode === 'lock' && !dock.contains(e.target as Node) && !(e.target as Element).closest?.('.fontpick, .menu, .cover-player') && !(e.target as Element).closest?.('.mini')) api.dismiss({ kind: 'input', detail: type })
    },
    { passive: true }
  )
}

// "Press Esc to close" fades in and out when a lyrics screen opens that only Esc closes.
const hint = document.createElement('div')
hint.className = 'stage-hint'
document.body.append(hint)
api.onSession(({ hint: text }) => {
  hint.classList.remove('show')
  if (!text) return
  hint.textContent = text
  void hint.offsetWidth // restart the fade animation
  hint.classList.add('show')
})
