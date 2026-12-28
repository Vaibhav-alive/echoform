import type { TimedLine, TimedLyrics } from '@shared/types'

export interface FlatWord {
  text: string
  start: number
  end: number
  line: number
  indexInLine: number
  global: number
}

export interface LyricsModel {
  words: FlatWord[]
  lines: TimedLine[]
}

export function buildModel(lyrics: TimedLyrics): LyricsModel {
  const words: FlatWord[] = []
  lyrics.lines.forEach((line, lineIndex) => {
    line.words.forEach((w, indexInLine) => {
      words.push({ text: w.text, start: w.start, end: w.end, line: lineIndex, indexInLine, global: words.length })
    })
  })
  pace(words)
  return { words, lines: lyrics.lines }
}

/** Shortest time a word stays current, so none is skipped over. */
const MIN_STEP_MS = 140

/**
 * Some sources stamp several words with (nearly) the same time, which jumps straight to
 * the last of them. Spread such bunches out: later where there is room, else earlier.
 */
function pace(words: FlatWord[]): void {
  const stamped = words.map((w) => w.start)
  for (let i = 1; i < words.length; i++) {
    const w = words[i]!
    w.start = Math.max(w.start, words[i - 1]!.start + MIN_STEP_MS)
  }
  // A bunch at the end of a line must not push into the next line: pull it back instead.
  for (let i = words.length - 2; i >= 0; i--) {
    const w = words[i]!
    const next = words[i + 1]!
    if (next.line !== w.line) {
      w.start = Math.min(w.start, stamped[i + 1]! - MIN_STEP_MS)
      next.start = Math.min(next.start, stamped[i + 1]!)
    } else w.start = Math.min(w.start, next.start - MIN_STEP_MS)
  }
  for (const w of words) w.end = Math.max(w.end, w.start)
}

/** Index of the last item whose start is <= t (binary search); -1 before the first. */
function lastStartedBefore(items: { start: number }[], t: number): number {
  let lo = 0
  let hi = items.length - 1
  let found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (items[mid]!.start <= t) {
      found = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return found
}

/** The word being sung (or last sung, through gaps); -1 before the first word. */
export const activeWordIndex = (model: LyricsModel, t: number): number => lastStartedBefore(model.words, t)

export const activeLineIndex = (model: LyricsModel, t: number): number => lastStartedBefore(model.lines, t)

/** Milliseconds until the next word starts (Infinity when no word follows), so frames can land on time. */
export function msUntilNextWord(model: LyricsModel, t: number): number {
  const next = model.words[activeWordIndex(model, t) + 1]
  return next ? next.start - t : Number.POSITIVE_INFINITY
}
