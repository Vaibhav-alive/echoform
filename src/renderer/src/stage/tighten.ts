import type { TimedLyrics } from '@shared/types'

/** Limits for one syllable. Lower the maximum if words trail the singer, raise it if they run ahead. */
const FASTEST_MS = 190
const SLOWEST_MS = 420

/** Little words that singers pass over quickly. */
const QUICK = new Set(['a', 'an', 'the', 'to', 'of', 'and', 'in', 'on', 'i', 'it', 'is', 'my', 'me', 'so', 'but', 'that'])

function syllables(text: string): number {
  const word = text.toLowerCase().replace(/[^\p{L}']/gu, '')
  // Chinese, Japanese and Korean: one per character.
  const asian = word.match(/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/gu)
  if (asian) return asian.length
  const groups = word.replace(/(?<=[^aeiouy])e$/, '').match(/[aeiouy]+/g)
  return Math.max(1, groups?.length ?? 1)
}

/** How long a word takes compared with the others. */
function weight(text: string): number {
  const plain = text.toLowerCase().replace(/[^\p{L}']/gu, '')
  let w = syllables(text) + 0.25
  if (QUICK.has(plain)) w *= 0.65
  if (/[,;:.!?…]$/.test(text)) w += 0.5
  return w
}

/** The speed this song is really sung at: taken from its busier lines, which have the least silence. */
function songPace(lyrics: TimedLyrics): number {
  const paces = lyrics.lines
    .filter((l) => l.words.length >= 4)
    .map((l) => (l.words.at(-1)!.end - l.words[0]!.start) / l.words.reduce((n, w) => n + weight(w.text), 0))
    .sort((x, y) => x - y)
  const typical = paces[Math.floor(paces.length * 0.35)] ?? 320
  return Math.min(SLOWEST_MS, Math.max(FASTEST_MS, typical))
}

/**
 * When the source only times whole lines, word times are guesses. Each line starts on its real
 * time; its words share it by syllables, at the song's pace, with the last word held longer.
 */
export function tighten(lyrics: TimedLyrics): TimedLyrics {
  lyrics = unbunch(lyrics)
  if (lyrics.wordTiming !== 'estimated') return lyrics
  const pace = songPace(lyrics)
  const lines = lyrics.lines.map((line) => {
    const first = line.words[0]
    const last = line.words.at(-1)
    if (!first || !last) return line
    const weights = line.words.map((w) => weight(w.text))
    // The last word is usually drawn out.
    weights[weights.length - 1]! += 0.8
    const total = weights.reduce((x, y) => x + y, 0)
    const span = Math.min(last.end - first.start, total * pace)
    let done = 0
    const words = line.words.map((w, i) => {
      const start = first.start + Math.round((span * done) / total)
      done += weights[i]!
      return { ...w, start, end: first.start + Math.round((span * done) / total) }
    })
    return { ...line, words }
  })
  // The last word of a line stays up until the next line, so the squeeze leaves no blank
  // that would bring back the cover card. Real breaks (10 s or more) still show it.
  const held = lines.map((line, i) => {
    const next = lines[i + 1]?.words[0]
    const sungUntil = lyrics.lines[i]!.words.at(-1)?.end
    const last = line.words.at(-1)
    if (!next || !last || sungUntil === undefined || next.start - sungUntil >= 10_000) return line
    return { ...line, words: [...line.words.slice(0, -1), { ...last, end: Math.max(last.end, next.start) }] }
  })
  return { ...lyrics, lines: held }
}


/**
 * Some word-timed files cram a line's words into a split second and then sit on the last one.
 * Only that exact pattern is changed: those words are spread at a singing pace from the first.
 */
function unbunch(lyrics: TimedLyrics): TimedLyrics {
  const lines = lyrics.lines.map((line, i) => {
    const first = line.words[0]
    const last = line.words.at(-1)
    const n = line.words.length
    if (!first || !last || n < 3) return line
    const until = lyrics.lines[i + 1]?.words[0]?.start ?? line.end
    const crammed = (last.start - first.start) / (n - 1) < 250
    if (!crammed || until - last.start < 2000) return line
    const step = Math.min(500, (until - first.start) / n)
    const words = line.words.map((w, k) => ({
      ...w,
      start: Math.round(first.start + k * step),
      end: Math.round(k === n - 1 ? Math.max(w.end, first.start + n * step) : first.start + (k + 1) * step)
    }))
    return { ...line, words }
  })
  return { ...lyrics, lines }
}
