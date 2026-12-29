// Shows "finding lyrics" / "can't find lyrics" on the lyrics screen. Run from the project folder.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
const PILL = 'src/renderer/src/stage/status-pill.ts'
if (existsSync(PILL)) {
  console.log('Already installed.')
  process.exit(0)
}
const edits = [
  ['src/shared/ipc.ts', 'export interface StageConfig {', "\n  status?: import('./types').LyricsStatus"],
  ['src/main/ui/stage-controller.ts', 'export interface StageContent {', "\n  status?: import('@shared/types').LyricsStatus"],
  ['src/main/ui/stage-controller.ts', 'offsetMs: c.offsetMs,', '\n        status: c.status,'],
  ['src/main/app-controller.ts', 'lyrics: hasLyrics ? this.timed : null,', ' status: this.status,'],
  ['src/renderer/src/stage/main.ts', 'cover.setTrack(state.track)', '\n  showStatus(state.config.status, state.track)']
]
const out = {}
for (const [file, anchor, added] of edits) {
  const s = out[file] ?? readFileSync(file, 'utf8')
  if (!s.includes(anchor)) {
    console.error(`Could not find "${anchor}" in ${file}. Nothing was changed.`)
    process.exit(1)
  }
  out[file] = s.replace(anchor, () => anchor + added)
}
const main = 'src/renderer/src/stage/main.ts'
out[main] = "import { showStatus } from './status-pill'\n" + out[main]

out[PILL] = `import '../css/status-pill.css'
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
`
out['src/renderer/src/css/status-pill.css'] = `.status-pill { position: fixed; left: 50%; bottom: 3vh; z-index: 16; display: flex; align-items: center; gap: 1.4vh; padding: 1.2vh 2.4vh 1.2vh 1.8vh; white-space: nowrap; pointer-events: none;
  color: #fff; font-family: 'Inter Variable', sans-serif; border-radius: 99px; background: rgba(24, 24, 30, 0.72); border: 1px solid #ffffff2e; box-shadow: 0 1.5vh 4vh #0008;
  opacity: 0; visibility: hidden; transform: translate(-50%, 2vh); transition: opacity 0.4s, transform 0.4s, visibility 0.4s; }
body[data-mode='lock'] .status-pill.show { opacity: 1; visibility: visible; transform: translate(-50%, 0); }
body[data-mode='lock'].controls .status-pill { opacity: 0; }
.status-pill b, .status-pill span { display: block; line-height: 1.35; }
.status-pill b { font-size: 1.7vh; font-weight: 600; }
.status-pill span { font-size: 1.35vh; opacity: 0.65; }
.status-pill i { width: 1.2vh; height: 1.2vh; border-radius: 50%; background: #ffb454; box-shadow: 0 0 1.2vh currentColor; color: #ffb454; }
.status-pill[data-status='error'] i { background: #ff6b6b; color: #ff6b6b; }
.status-pill[data-status='instrumental'] i { background: #8ab4ff; color: #8ab4ff; }
.status-pill[data-status='searching'] i { box-sizing: border-box; width: 1.8vh; height: 1.8vh; background: none; box-shadow: none; border: 0.25vh solid #ffffff40; border-top-color: #fff; animation: status-spin 0.8s linear infinite; }
@keyframes status-spin { to { rotate: 360deg; } }
`
for (const [file, content] of Object.entries(out)) writeFileSync(file, content)
console.log('Done: lyrics status now shows on screen.')