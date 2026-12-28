import '../css/mini-player.css'

type State = { playing: boolean; shuffle: boolean; repeat: string } | null
type Track = { title: string; artist: string; durationMs: number } | null

const icon = (d: string): string => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`
const PLAY = icon('M7 4l13 8-13 8z')
const PAUSE = icon('M6 4h4v16H6zM14 4h4v16h-4z')
const PREV = icon('M12 5L2 12l10 7zM22 5l-10 7 10 7z')
const NEXT = icon('M2 5l10 7-10 7zM12 5l10 7-10 7z')
const SHUFFLE = icon('M3 6h4l10 12h2v-3l4 4-4 4v-3h-3L6 8H3zM3 18h3l3-4 1.5 2L7 20H3zM13 10l3-4h3V3l4 4-4 4V8h-2l-2.500 4z')
const REPEAT = icon('M7 6h10V3l5 4-5 4V8H7v4H5V8a2 2 0 012-2zm10 12H7v3l-5-4 5-4v3h10v-4h2v4a2 2 0 01-2 2z')
const clock = (ms: number): string => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

/** The small player that stays at the bottom while lyrics play. */
export function createMiniPlayer(api: { media(command: string): Promise<State> }) {
  const el = document.createElement('div')
  el.className = 'mini'
  el.hidden = true
  el.innerHTML =
    '<div class="mini-art"></div><div class="mini-text"><b></b><span></span></div>' +
    '<div class="mini-line"><small></small><div class="mini-bar"><u></u></div><small></small></div>' +
    `<div class="mini-keys"><button data-c="shuffle" title="Shuffle">${SHUFFLE}</button><button data-c="prev" title="Previous">${PREV}</button>` +
    `<button data-c="toggle" title="Play or pause">${PAUSE}</button><button data-c="next" title="Next">${NEXT}</button>` +
    `<button data-c="repeat" title="Repeat">${REPEAT}</button></div>`
  document.body.append(el)
  const [now, total] = el.querySelectorAll('small')
  const fill = el.querySelector('u')!
  const bar = el.querySelector<HTMLElement>('.mini-bar')!
  const key = (name: string): HTMLButtonElement => el.querySelector<HTMLButtonElement>(`[data-c="${name}"]`)!
  let duration = 0
  let song = ''
  let second = -1

  const show = (state: State): void => {
    if (!state) return
    key('toggle').innerHTML = state.playing ? PAUSE : PLAY
    key('shuffle').classList.toggle('on', state.shuffle)
    key('repeat').classList.toggle('on', state.repeat !== 'None')
    key('repeat').classList.toggle('one', state.repeat === 'Track')
  }
  const send = (command: string): void => void api.media(command).then(show)

  const art = el.querySelector<HTMLElement>('.mini-art')!
  art.title = 'Show controls'
  let closing = 0
  // Folds back to just the cover once it has been left alone for a while.
  const stayOpen = (): void => {
    clearTimeout(closing)
    closing = window.setTimeout(() => (el.matches(':hover') ? stayOpen() : el.classList.remove('open')), 5000)
  }
  art.addEventListener('click', () => {
    const open = el.classList.toggle('open')
    el.animate([{ scale: open ? 0.7 : 1.25, opacity: 0.5 }, { scale: 1, opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.9,.2,1)' })
    if (open) {
      send('state')
      stayOpen()
    }
  })

  /** From the big cover in the middle, shrink and glide into the corner. */
  let intro = false
  const glide = (): void => {
    const from = document.querySelector('.cover-art')?.getBoundingClientRect()
    el.classList.remove('open')
    const to = art.getBoundingClientRect()
    if (!from?.width || !to.width) return
    const dx = from.left + from.width / 2 - (to.left + to.width / 2)
    const dy = from.top + from.height / 2 - (to.top + to.height / 2)
    el.animate(
      [
        { transformOrigin: `${to.width / 2}px ${to.height / 2}px`, transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})`, opacity: 1 },
        { transformOrigin: `${to.width / 2}px ${to.height / 2}px`, transform: 'none', opacity: 1 }
      ],
      { duration: 1100, easing: 'cubic-bezier(.65,0,.15,1)' }
    )
  }

  el.addEventListener('click', (e) => {
    if (el.classList.contains('open')) stayOpen()
    const command = (e.target as Element).closest('button')?.getAttribute('data-c')
    if (command) send(command)
  })
  bar.addEventListener('click', (e) => {
    const box = bar.getBoundingClientRect()
    if (duration) send(`seek ${Math.round(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * duration)}`)
  })
  // Keeps the buttons right when Spotify is changed from elsewhere.
  setInterval(() => {
    if (!el.hidden && document.body.dataset.mode === 'lock' && !document.hidden) send('state')
  }, 3000)

  return {
    setTrack(track: Track): void {
      el.hidden = !track
      duration = track?.durationMs ?? 0
      el.querySelector('b')!.textContent = track?.title ?? ''
      el.querySelector('span')!.textContent = track?.artist ?? ''
      total!.textContent = clock(duration)
      const next = track ? `${track.title}|${track.artist}` : ''
      if (next !== song) {
        song = next
        if (track) send('state')
      }
    },
    tick(ms: number): void {
      const big = !!document.querySelector('.cover.show')
      if (intro && !big && !el.hidden && document.body.dataset.mode === 'lock') glide()
      intro = big
      const at = Math.max(0, Math.min(ms, duration || ms))
      if (Math.floor(at / 250) === second) return
      second = Math.floor(at / 250)
      now!.textContent = clock(at)
      fill.style.width = `${duration ? (at / duration) * 100 : 0}%`
    }
  }
}
