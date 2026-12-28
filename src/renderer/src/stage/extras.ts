import { setFontStack } from './util'

const FONTS: [name: string, stack: string][] = [
  ['Default', ''],
  ['Inter', "'Inter Variable'"],
  ['Outfit', "'Outfit Variable'"],
  ['Georgia', 'Georgia'],
  ['Handwritten', "'Segoe Print'"],
  ['Bahnschrift', 'Bahnschrift'],
  ['Impact', 'Impact'],
  ['Typewriter', "'Courier New'"]
]

let close: (() => void) | null = null

/** A small glass menu that opens above its button. */
function openMenu(anchor: HTMLElement, items: { label: string; font?: string }[], current: number, pick: (i: number) => void): void {
  close?.()
  const menu = document.createElement('div')
  menu.className = 'menu'
  menu.setAttribute('role', 'menu')
  const rows = items.map((item, i) => {
    const row = document.createElement('button')
    row.textContent = item.label
    row.setAttribute('role', 'menuitemradio')
    row.setAttribute('aria-checked', String(i === current))
    if (item.font) row.style.fontFamily = item.font
    row.addEventListener('click', () => {
      close?.()
      pick(i)
    })
    return row
  })
  menu.append(...rows)
  document.body.append(menu)
  const at = anchor.getBoundingClientRect()
  const left = Math.max(12, Math.min(window.innerWidth - menu.offsetWidth - 12, at.left + at.width / 2 - menu.offsetWidth / 2))
  menu.style.left = left + 'px'
  menu.style.bottom = window.innerHeight - at.top + 10 + 'px'
  anchor.setAttribute('aria-expanded', 'true')

  // While open, keys and outside clicks belong to the menu, not to "close the lyrics screen".
  const key = (e: KeyboardEvent): void => {
    e.stopImmediatePropagation()
    e.preventDefault()
    const i = rows.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') close?.()
    else if (e.key === 'ArrowDown') rows[(i + 1) % rows.length]!.focus()
    else if (e.key === 'ArrowUp') rows[(i <= 0 ? rows.length : i) - 1]!.focus()
    else if (e.key === 'Enter' || e.key === ' ') rows[i]?.click()
  }
  const outside = (e: Event): void => {
    const target = e.target as Element
    if (menu.contains(target) || anchor.contains(target)) return
    close?.()
    if (!target.closest('.dock, .mini, .fontpick')) e.stopImmediatePropagation()
  }
  window.addEventListener('keydown', key, true)
  window.addEventListener('mousedown', outside, true)
  close = () => {
    close = null
    menu.remove()
    anchor.setAttribute('aria-expanded', 'false')
    window.removeEventListener('keydown', key, true)
    window.removeEventListener('mousedown', outside, true)
  }
  rows[current]?.focus({ preventScroll: true })
}

const toggleMenu = (anchor: HTMLElement, open: () => void): void => {
  if (anchor.getAttribute('aria-expanded') === 'true') close?.()
  else open()
}

/** The font menu, bottom left. The choice is remembered. */
export function createFontPicker(changed: () => void): void {
  const button = document.createElement('button')
  button.className = 'fontpick'
  button.title = 'Change font'
  document.body.append(button)
  let at = Math.max(0, FONTS.findIndex(([name]) => name === localStorage.getItem('font')))
  const apply = (): void => {
    const [name, stack] = FONTS[at]!
    button.textContent = 'Aa  ' + name + '  ▴'
    localStorage.setItem('font', name)
    document.body.toggleAttribute('data-font', !!stack)
    document.documentElement.style.setProperty('--stage-font', stack + ', sans-serif')
    setFontStack(stack)
    void document.fonts.load('700 40px ' + (stack || "'Inter Variable'")).then(changed)
  }
  button.addEventListener('click', () =>
    toggleMenu(button, () =>
      openMenu(button, FONTS.map(([label, stack]) => ({ label, font: stack || "'Inter Variable'" })), at, (i) => {
        at = i
        apply()
      })
    )
  )
  apply()
}

/** The display menu in the control bar; it shows only with two or more displays. */
export function createDisplaySwitch(dock: HTMLElement, api: { displays(choice?: number): Promise<{ labels: string[]; current: number }> }): () => void {
  const button = document.createElement('button')
  button.className = 'displaypick'
  button.title = 'Choose display'
  button.hidden = true
  dock.insertBefore(button, dock.querySelector('[data-x]'))
  let labels: string[] = []
  let current = 0
  const refresh = (choice?: number): Promise<void> =>
    api.displays(choice).then((list) => {
      labels = list.labels
      current = list.current
      button.hidden = labels.length < 2
      button.textContent = (labels[current] ?? '').split('  ')[0] + '  ▴'
    })
  button.addEventListener('click', () =>
    toggleMenu(button, () => void refresh().then(() => openMenu(button, labels.map((label) => ({ label })), current, (i) => void refresh(i))))
  )
  void refresh()
  return () => void refresh()
}
