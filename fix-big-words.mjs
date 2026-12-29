// Stops big words lagging, and keeps the sung word's case and weight. Run from the project folder.
import { readFileSync, writeFileSync } from 'node:fs'
const FILE = 'src/renderer/src/stage/styles/cinematic.ts'
const CSS = 'src/renderer/src/css/stage.css'
let s = readFileSync(FILE, 'utf8')
let css = readFileSync(CSS, 'utf8')

const block = /^ *const fit = Math\.min[\s\S]*?setStyle\(n, 'filter',[^\n]*$/m
const code = `        // One font size per word and growth by scaling, so big text is not laid out again every frame.
        setStyle(n, 'font-size', \`\${(size * 1.05).toFixed(0)}px\`)
        const width = n.offsetWidth || 1
        const wanted = grown / 1.05
        const scale = wanted * Math.min(1, (W * 0.75) / Math.max(1, width * wanted))
        const half = (width * scale) / 2
        x = clamp(x, half, Math.max(half, W - half))
        setStyle(n, 'z-index', now ? '3' : '1')
        setStyle(n, 'transform', \`translate(\${x.toFixed(1)}px, \${y.toFixed(1)}px) translate(-50%, -50%) scale(\${(scale * stretch).toFixed(3)})\`)
        setStyle(n, 'opacity', opacity.toFixed(2))
        // Large blurs are the costliest part: cap them and change them in steps.
        const soft = Math.min(8, Math.round(blur / 2) * 2)
        setStyle(n, 'filter', soft ? \`blur(\${soft}px)\` : 'none')`

if (!s.includes('const wanted = grown')) {
  if (!block.test(s)) {
    console.error('Could not find the word sizing lines in ' + FILE + '. Nothing was changed.')
    process.exit(1)
  }
  s = s.replace(block, () => code)
  // One soft trail instead of three stacked ones.
  s = s.replace("'0 .1em .08em #fff9, 0 .22em .14em #fff6, 0 .38em .2em #fff3'", "'0 .22em .14em #fff6'")
}
const mark = '/* Sung word keeps its case and weight. */'
if (!css.includes(mark)) {
  css += `
${mark}
.cine-word { will-change: transform, opacity; }
.cine-word.now { font-weight: 300; text-transform: none; letter-spacing: -0.015em; text-shadow: 0 0 14px #fff8; }
`
}
writeFileSync(FILE, s)
writeFileSync(CSS, css)
console.log('Done.')
