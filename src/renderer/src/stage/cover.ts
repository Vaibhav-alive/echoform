import { activeWordIndex, type LyricsModel } from './model'

/** The "now playing" card: before the singing starts and during long instrumental gaps. */
export function createCover(parent: HTMLElement) {
  const el = document.createElement('div')
  el.className = 'cover'
  el.innerHTML = '<div class="cover-glow"></div><div class="cover-art"></div><div class="cover-player"><i></i><b></b><span></span><em><u></u></em><p><button data-c="prev" title="Previous">\u23EA\uFE0E</button><button data-c="toggle" title="Play or pause">\u23F8\uFE0E</button><button data-c="next" title="Next">\u23E9\uFE0E</button></p></div>'
  const rings = Array.from({ length: 24 }, (_, i) => {
    const g = 40 + i * 38
    return `<rect x="${640 - g}" y="${300 - g * 0.8}" width="${320 + 2 * g}" height="${400 + 1.6 * g}" rx="${30 + i * 6}"/>`
  }).join('')
  el.querySelector('.cover-glow')!.innerHTML =
    `<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"><filter id="wavy" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence baseFrequency="0.006" numOctaves="1" seed="4"/><feDisplacementMap in="SourceGraphic" scale="46"/></filter><g filter="url(#wavy)">${rings}</g></svg>`
  parent.append(el)
  let length = 0
  const send = (command: string): void =>
    void window.lyricsApp.stage.media(command).then((state) => {
      if (state) el.querySelector('[data-c="toggle"]')!.textContent = state.playing ? '\u23F8\uFE0E' : '\u25B6\uFE0E'
    })
  el.querySelector('.cover-player')!.addEventListener('click', (e) => {
    const target = e.target as Element
    const command = target.closest('button')?.getAttribute('data-c')
    if (command) return send(command)
    const bar = target.closest('em')
    if (!bar || !length) return
    const box = bar.getBoundingClientRect()
    const part = Math.min(1, Math.max(0, ((e as MouseEvent).clientX - box.left) / box.width))
    send(`seek ${Math.round(part * length)}`)
  })
  const title = el.querySelector('b')!
  const artist = el.querySelector('span')!
  const bar = el.querySelector('u')!
  let duration = 0
  return {
    setTrack(track: { title: string; artist: string; durationMs: number } | null): void {
      el.hidden = !track
      title.textContent = track?.title ?? ''
      artist.textContent = track?.artist ?? ''
      duration = track?.durationMs ?? 0
    },
    /** Returns true while the card is up. */
    update(model: LyricsModel | null, t: number): boolean {
      const words = model?.words ?? []
      const i = model ? activeWordIndex(model, t) : -1
      const next = words[i + 1]
      const show =
        !el.hidden &&
        (!words.length || (i < 0 ? t < words[0]!.start - 800 : t - words[i]!.end > 5000 && (!next || next.start - t > 800)))
      if (show && !el.classList.contains('show')) send('state')
      length = duration
      el.classList.toggle('show', show)
      bar.style.width = `${duration ? Math.min(100, (t / duration) * 100) : 0}%`
      return show
    }
  }
}
