import { expect, it } from 'vitest'
import { buildModel } from '../src/renderer/src/stage/model'
it('paces bunched words', () => {
  const line = (times: number[]) => ({ text: 'x', start: times[0]!, end: times.at(-1)! + 100, words: times.map((t) => ({ text: 'w', start: t, end: t })) })
  const m = buildModel({ lines: [line([1000, 1500, 1500, 1500]), line([1600, 2000])], wordTiming: 'native' })
  const s = m.words.map((w) => w.start)
  for (let i = 1; i < s.length; i++) expect(s[i]! - s[i - 1]!).toBeGreaterThanOrEqual(140)
})
