import { EMOJI_ICONS } from './emoji-flat'
import { FLUENT_ICONS } from './fluent.gen'
import { lemmaCandidates } from './lemma'
import { WORD_ICONS } from './word-map'

export type IconRef =
  | { kind: 'emoji'; char: string }
  | { kind: 'fluent'; name: string; body: string; size: number }

const cache = new Map<string, IconRef | null>()

/** The icon for a sung word, or null when the word has none. */
export function resolveIcon(word: string): IconRef | null {
  const key = word.toLowerCase()
  const hit = cache.get(key)
  if (hit !== undefined) return hit

  let ref: IconRef | null = null
  for (const candidate of lemmaCandidates(word)) {
    const value = WORD_ICONS[candidate]
    if (!value) continue
    if (value.startsWith('e:')) {
      ref = { kind: 'emoji', char: value.slice(2) }
      break
    }
    const icon = FLUENT_ICONS[value.slice(2)]
    if (icon) {
      ref = { kind: 'fluent', name: value.slice(2), ...icon }
      break
    }
  }
  cache.set(key, ref)
  return ref
}

/** Inline markup for a word's icon, drawn in the surrounding text colour; '' when the word has none. */
export function inlineIconHtml(word: string): string {
  const ref = resolveIcon(word)
  if (!ref) return ''
  const flat = ref.kind === 'emoji' ? EMOJI_ICONS[ref.char] : undefined
  if (flat) return `<span class="visual-icon inline-icon">${fluentSvg(flat, 'currentColor')}</span>`
  return ref.kind === 'emoji'
    ? monoEmoji(ref.char)
    : `<span class="visual-icon inline-icon">${fluentSvg(ref, 'currentColor')}</span>`
}

/** Standalone SVG markup for a Fluent icon filled with `color`. */
export function fluentSvg(icon: { body: string; size: number }, color: string): string {
  const body = icon.body.replace(/currentColor/g, color)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${icon.size} ${icon.size}" width="${icon.size}" height="${icon.size}" fill="${color}">${body}</svg>`
}

const emojiImages = new Map<string, string>()

/** A colour emoji redrawn once as a flat white-grey picture: far cheaper to scale and blur. */
type Pixels = { data: Uint8ClampedArray }
type Pen = {
  font: string
  textAlign: string
  textBaseline: string
  fillText(text: string, x: number, y: number): void
  getImageData(x: number, y: number, w: number, h: number): Pixels
  putImageData(image: Pixels, x: number, y: number): void
}
type Canvas = { width: number; height: number; getContext(kind: '2d'): Pen | null; toDataURL(): string }

function monoEmoji(char: string): string {
  let src: string | undefined = emojiImages.get(char)
  if (src === undefined) {
    src = ''
    // This file is also type-checked without the DOM, hence the small types above.
    const page = (globalThis as { document?: { createElement(tag: string): unknown } }).document
    const canvas = page ? (page.createElement('canvas') as Canvas) : null
    const ctx = canvas?.getContext('2d')
    if (canvas && ctx) {
      canvas.width = canvas.height = 160
      ctx.font = '128px "Segoe UI Emoji"'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(char, 80, 88)
      const image = ctx.getImageData(0, 0, 160, 160)
      const d = image.data
      for (let i = 0; i < d.length; i += 4) {
        const light = 0.3 * d[i]! + 0.59 * d[i + 1]! + 0.11 * d[i + 2]!
        d[i] = d[i + 1] = d[i + 2] = 135 + light * 0.47
      }
      ctx.putImageData(image, 0, 0)
      src = canvas.toDataURL()
    }
    emojiImages.set(char, src)
  }
  return src
    ? `<img class="inline-icon mono-emoji" alt="" src="${src}">`
    : `<span class="visual-icon emoji inline-icon">${char}</span>`
}
