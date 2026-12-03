import type { RideTrick, Skate, Trick } from './skate'

type Line = { tricks: RideTrick[]; base: number; remaining: number }
type BankedLine = { points: number; kinds: Set<Trick>; grind: number; manual: number }
type Challenge = {
  id: string; spot: number; name: string; guide: string; touchGuide?: string; unit: string; seconds: number
  tiers: readonly [number, number, number]; measure: (line: BankedLine) => number
}
const lineSeconds = 2.35
export const medals = ['Без медали', 'Бронза', 'Серебро', 'Золото'] as const
export const challenges: readonly Challenge[] = [
  { id: 'esenina-line', spot: 0, name: 'Первая линия', guide: 'Свяжи три разных трюка за одну линию.', unit: 'очк.',
    seconds: 40, tiers: [450, 800, 1250], measure: line => line.kinds.size >= 3 ? line.points : 0 },
  { id: 'esenina-rail', spot: 0, name: 'По трубе', guide: 'Разгоняйся прямо и прыгни у жёлтой полосы. Засчитывается самый длинный грайнд.', unit: 'м',
    seconds: 40, tiers: [3.5, 5, 6.1], measure: line => line.grind },
  { id: 'school-manual', spot: 1, name: 'На двух колёсах', guide: 'Разгонись, отпусти W и держи Shift. Короткие нажатия A/D помогают держать равновесие.',
    touchGuide: 'Разгонись, отпусти стик и держи «Мэнуал». Слегка отклоняй стик в стороны для равновесия.', unit: 'м',
    seconds: 45, tiers: [10, 18, 24], measure: line => line.manual },
  { id: 'school-score', spot: 1, name: 'После уроков', guide: 'Набери очки за одну чистую линию. Разные трюки повышают множитель.', unit: 'очк.',
    seconds: 45, tiers: [500, 1000, 1750], measure: line => line.points },
  { id: 'artists-air', spot: 2, name: 'Над проспектом', guide: 'Приземли спин 360° и сальто в одной линии.', unit: 'очк.',
    seconds: 45, tiers: [900, 1400, 2000], measure: line => line.kinds.has('Спин 360°') && line.kinds.has('Сальто') ? line.points : 0 },
  { id: 'artists-chain', spot: 2, name: 'Без остановки', guide: 'Собери самую длинную линию из разных трюков.', unit: 'трюков',
    seconds: 55, tiers: [3, 4, 5], measure: line => line.kinds.size },
]

type RecordBook = Partial<Record<string, number>>
export type RideResult = { challenge: Challenge; medal: number; value: number; newRecord: boolean }
type Attempt = { challenge: Challenge; time: number; value: number }
export const medalFor = (challenge: Challenge, value = 0) => challenge.tiers.filter(tier => value >= tier).length

function readRecords(): RecordBook {
  try {
    const parsed = JSON.parse(localStorage.getItem('sikeyrosa-skate-records') ?? '{}')
    return Object.fromEntries(challenges.flatMap(({ id }) => Number.isFinite(parsed?.[id]) && parsed[id] > 0 ? [[id, parsed[id]]] : []))
  } catch { return {} }
}

export function skateSession() {
  const records = readRecords()
  let line: Line | undefined
  let attempt: Attempt | undefined
  let score = 0
  let best = 0
  let flash: { text: string; kind: 'landed' | 'lost' | 'info'; time: number } | undefined
  const multiplier = () => Math.min(5, new Set(line?.tricks.map(({ label }) => label)).size)

  function bank() {
    if (!line) return
    const points = line.base * multiplier()
    const tricks = line.tricks
    const longest = (label: Trick) => Math.max(0, ...tricks.filter(trick => trick.label === label).map(trick => trick.distance))
    const banked: BankedLine = { points, kinds: new Set(tricks.map(({ label }) => label)),
      grind: longest('Грайнд'), manual: longest('Мэнуал') }
    score += points
    best = Math.max(best, points)
    if (attempt) attempt.value = Math.max(attempt.value, attempt.challenge.measure(banked))
    if (tricks.length > 1) flash = { text: `Линия +${points}`, kind: 'landed', time: 2 }
    line = undefined
  }

  function finish() {
    if (!attempt) return
    bank()
    const { challenge, value } = attempt
    attempt = undefined
    const newRecord = value > (records[challenge.id] ?? 0)
    if (newRecord) {
      records[challenge.id] = value
      try { localStorage.setItem('sikeyrosa-skate-records', JSON.stringify(records)) } catch { /* Play remains available. */ }
    }
    return { challenge, medal: medalFor(challenge, value), value, newRecord }
  }

  return {
    get attempt() { return attempt },
    get line() { return line },
    get multiplier() { return multiplier() },
    get score() { return score },
    get best() { return best },
    get notice() { return flash },
    records,
    reset() { line = undefined; attempt = undefined; flash = undefined; score = 0; best = 0 },
    restartLine() { line = undefined; flash = undefined },
    abandon() { attempt = undefined; line = undefined; flash = undefined },
    message(text: string) { flash = { text, kind: 'info', time: 2.25 } },
    start(challenge: Challenge) { line = undefined; flash = undefined; attempt = { challenge, value: 0, time: challenge.seconds } },
    finish,
    update(board: Skate, delta: number, crashed: boolean) {
      if (flash) {
        flash.time -= delta
        if (flash.time <= 0) flash = undefined
      }
      if (crashed) {
        line = undefined
        flash = { text: 'Падение · линия прервана', kind: 'lost', time: 2.4 }
      } else if (board.events.length) {
        line ??= { tricks: [], base: 0, remaining: lineSeconds }
        for (const trick of board.events) {
          const repeat = line.tricks.filter(item => item.label === trick.label).length
          line.base += Math.max(1, Math.round(trick.points / (1 + repeat * 1.6)))
          line.tricks.push(trick)
        }
        line.remaining = lineSeconds
      }
      if (line && !board.air && !board.rail && !board.manual) {
        line.remaining -= delta
        if (line.remaining <= 0) bank()
      }
      if (attempt) {
        attempt.time = Math.max(0, attempt.time - delta)
        if (attempt.time === 0) return finish()
      }
    },
  }
}
