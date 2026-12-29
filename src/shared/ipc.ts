import type { SceneLayout } from './screens'
import type { ColorRole, Palette, PlaybackAnchor, ShowOn, StyleId, TimedLyrics, TrackInfo } from './types'

export const IPC = {
  stageState: 'stage:state',
  stageAnchor: 'stage:anchor',
  stageDismiss: 'stage:dismiss',
  stageControl: 'stage:control',
  stageSession: 'stage:session',
  stageSnapshot: 'stage:snapshot',
  stageSnapshotDone: 'stage:snapshot-done',
  colorsGet: 'colors:get',
  colorsSet: 'colors:set',
  colorsAutoSync: 'colors:auto-sync',
  colorsReset: 'colors:reset',
  colorsState: 'colors:state',
  colorsStyle: 'colors:style',
  colorsOffset: 'colors:offset'
} as const

export interface StageConfig {
  status?: import('./types').LyricsStatus
  style: StyleId
  mode: ShowOn
  palette: Palette
  /** Extracted album-art colors for Cinematic, independent of Auto Sync. */
  coverPalette?: Palette | null
  offsetMs: number
  /** Album art as a data URL, for backdrops. */
  art?: string | null
  /** "Both Displays": the scene spans every display and this window shows its own part. */
  screens?: SceneLayout
}

/** Everything the stage needs besides the moving playback clock. */
export interface StageState {
  track: TrackInfo | null
  lyrics: TimedLyrics | null
  config: StageConfig
}

/** Snapshot mode: render exactly this moment, then acknowledge with the same id. */
export interface SnapshotRequest {
  id: number
  songMs: number
  wallMs: number
}

/** Input on the lyrics screen: Esc always means "close"; anything else only closes some sessions. */
export interface DismissRequest {
  kind: 'escape' | 'input'
  /** What happened, for the log. */
  detail: string
}

/** Sent when the lyrics screen opens. */
export interface StageSessionInfo {
  /** A short on-screen tip (e.g. "Press Esc to close"), or null. */
  hint: string | null
}

export interface ColorsState {
  autoSync: boolean
  style: StyleId
  offsetMs: number
  colors: Record<ColorRole, string>
  /** What the stage is drawing right now (album palette when Auto Sync is on). */
  effective: Palette
}

export interface StageApi {
  onState(cb: (state: StageState) => void): () => void
  onAnchor(cb: (anchor: PlaybackAnchor) => void): () => void
  onSnapshot(cb: (req: SnapshotRequest) => void): () => void
  onSession(cb: (info: StageSessionInfo) => void): () => void
  snapshotDone(id: number): void
  /** Input on the lyrics screen; the main process decides whether it closes the screen. */
  dismiss(request: DismissRequest): void
  displays(choice?: number): Promise<{ labels: string[]; current: number }>
  media(command: string): Promise<{ playing: boolean; shuffle: boolean; repeat: string } | null>
  control(change: { style?: number; offset?: number; shift?: number }): void
}

export interface ColorsApi {
  get(): Promise<ColorsState>
  set(role: ColorRole, hex: string): void
  setAutoSync(on: boolean): void
  reset(): void
  setStyle(style: StyleId): void
  setOffset(ms: number): void
  onState(cb: (state: ColorsState) => void): () => void
}

export interface LyricsAppApi {
  stage: StageApi
  colors: ColorsApi
}
