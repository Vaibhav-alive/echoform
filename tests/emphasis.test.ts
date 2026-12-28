import { describe, expect, it } from 'vitest'
import { wordEmphasis } from '../src/renderer/src/stage/emphasis'

describe('wordEmphasis', () => {
  it('shrinks function words and keeps content words large', () => {
    expect(wordEmphasis('the')).toBeLessThan(wordEmphasis('shame'))
    expect(wordEmphasis('a')).toBeLessThan(wordEmphasis('could'))
    expect(wordEmphasis('could')).toBeLessThan(wordEmphasis('shame'))
    expect(wordEmphasis('shame')).toBe(1)
  })

  it('ignores case and apostrophe style', () => {
    expect(wordEmphasis('The')).toBe(wordEmphasis('the'))
    expect(wordEmphasis('I’m')).toBe(wordEmphasis("i'm"))
  })

  it('stays within 0.5–1', () => {
    for (const w of ['a', 'oh', 'you', 'wonderful', '光', 'x']) {
      expect(wordEmphasis(w)).toBeGreaterThanOrEqual(0.5)
      expect(wordEmphasis(w)).toBeLessThanOrEqual(1)
    }
  })
})
