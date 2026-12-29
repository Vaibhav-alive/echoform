import '../css/status-pill.css'
import type { LyricsStatus } from '@shared/types'

const TEXT: Partial<Record<LyricsStatus, [string, string]>> = {
  searching: ['Finding lyrics', 'Just a moment'],
  'not-found': ["Can't find lyrics for this song", 'No synced lyrics available'],
  instrumental: ['Instrumental', 'Nothing to sing here'],
  error: ["Couldn't load lyrics", 'Check your connection. Trying again soon']
}

const pill = document.createElement('div')
pill.className = 'status-pill'
pill.innerHTML = '<i></i><div><b></b><span></span></div>'
document.body.append(pill)

export function showStatus(status: LyricsStatus | undefined, track: object | null): void {
  const text = track && status ? TEXT[status] : undefined
  pill.classList.toggle('show', !!text)
  if (!text) return
  pill.dataset.status = status
  pill.querySelector('b')!.textContent = text[0]
  pill.querySelector('span')!.textContent = text[1]
}
