import type { Skate } from './skate'
import type { YardFind } from './yard-props'

const practiceKey = 'sikeyrosa-skate-practice'
const findsKey = 'sikeyrosa-skate-finds'

function readStorage(key: string) {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as unknown }
  catch { return null }
}

function writeStorage(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Progress still works during this visit. */ }
}

export function rideGuide(practice: HTMLElement, skip: HTMLButtonElement, next: HTMLButtonElement, resumeFocus: () => void) {
  const title = practice.querySelector('strong')!
  const hint = practice.querySelector('span')!
  const steps = [
    { title: '1 / 3 · Разгон', keyboard: 'Удерживай W или ↑ и проедь вперёд.', touch: 'Отклони стик вверх и проедь вперёд.' },
    { title: '2 / 3 · Олли', keyboard: 'Нажми пробел и приземлись.', touch: 'Нажми «Олли» и приземлись.' },
    { title: '3 / 3 · Вращение', keyboard: 'Нажми K, чтобы сделать 360° и приземлиться.', touch: 'Нажми «360°» и дождись приземления.' },
  ]
  let step = -1
  let seen = readStorage(practiceKey) === true
  const touch = matchMedia('(pointer: coarse)')
  function render() {
    practice.hidden = step < 0
    if (step < 0) return
    const cue = steps[step]
    title.textContent = cue?.title ?? 'Разминка пройдена'
    hint.textContent = cue ? (touch.matches ? cue.touch : cue.keyboard) : 'Теперь можно попробовать заезд на медаль.'
    next.hidden = Boolean(cue)
    skip.textContent = cue ? 'Пропустить' : 'Закрыть'
  }
  function hide() { step = -1; render() }
  function dismiss() {
    seen = true
    writeStorage(practiceKey, true)
    hide()
  }
  skip.onclick = () => { dismiss(); resumeFocus() }
  touch.addEventListener('change', render)
  return {
    start(force = false) { step = force || !seen ? 0 : -1; render() },
    dismiss,
    hide,
    update(board: Skate) {
      if (step === 0 && board.speed >= 3.2 || step === 1 && board.events.some(trick => trick.label === 'Олли') ||
        step === 2 && board.events.some(trick => trick.label === 'Спин 360°')) {
        step += 1
        if (step === steps.length) {
          seen = true
          writeStorage(practiceKey, true)
        }
        render()
      }
    },
  }
}

export function yardAlbum(finds: readonly YardFind[]) {
  const saved = readStorage(findsKey)
  const found = new Set(finds.filter(({ id }) => Array.isArray(saved) && saved.includes(id)).map(({ id }) => id))
  return {
    finds, found,
    visit(board: Pick<Skate, 'x' | 'z' | 'fall'>) {
      if (board.fall) return
      const item = finds.find(({ at, id }) => !found.has(id) && Math.hypot(board.x - at[0], board.z - at[1]) <= 4.1)
      if (!item) return
      found.add(item.id)
      writeStorage(findsKey, [...found])
      return item
    },
  }
}
