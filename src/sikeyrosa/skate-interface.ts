import { skateSpots, southYard, type Skate } from './skate'
import { challenges, medalFor, medals, type RideResult, type skateSession } from './skate-session'

const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1, useGrouping: false })
const valueText = (value: number, unit: string) => `${number.format(Math.floor(value * 10) / 10)} ${unit}`

export function skateInterface(session: ReturnType<typeof skateSession>) {
  const get = <Element extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as Element
  const set = (id: string, value: string) => {
    const item = get(id)
    if (item.textContent !== value) item.textContent = value
  }
  const attemptCard = get('skate-attempt'), lineCard = get('skate-line'), balance = get('skate-balance')
  const lineWindow = get<HTMLProgressElement>('skate-line-window')
  const indicator = balance.querySelector('i')!
  const meter = balance.querySelector('.balance-track')!
  const soon = get('skate-trick')
  const touch = matchMedia('(pointer: coarse)')
  const instructions = (challenge: typeof challenges[number]) => (touch.matches && challenge.touchGuide) || challenge.guide
  let lastTrick: Skate['last'] = null
  let lastUntil = 0

  return {
    clear() { lastTrick = null; lastUntil = 0; soon.hidden = true },
    desk(start: (challenge: typeof challenges[number]) => void) {
      const list = get('skate-challenge-list')
      const earned = challenges.filter(challenge => medalFor(challenge, session.records[challenge.id]) > 0).length
      set('skate-medal-count', `Медали ${earned}/${challenges.length}`)
      list.replaceChildren(...skateSpots.map((spot, index) => {
        const group = document.createElement('section')
        const title = document.createElement('h3')
        title.textContent = spot.name
        const cards = challenges.filter(challenge => challenge.spot === index).map(challenge => {
          const card = document.createElement('button')
          const name = document.createElement('strong')
          const guide = document.createElement('span')
          const target = document.createElement('span')
          const mark = medalFor(challenge, session.records[challenge.id])
          card.className = 'ride-challenge'
          name.textContent = challenge.name
          guide.textContent = instructions(challenge)
          target.textContent = mark ? `${medals[mark]} · ${valueText(session.records[challenge.id]!, challenge.unit)}`
            : `От ${valueText(challenge.tiers[0], challenge.unit)} · ${challenge.seconds} с`
          target.dataset.medal = String(mark)
          card.append(name, guide, target)
          card.onclick = () => start(challenge)
          return card
        })
        group.append(title, ...cards)
        return group
      }))
    },
    result({ challenge, medal, value, newRecord }: RideResult) {
      set('skate-result-name', challenge.name)
      set('skate-result-title', medals[medal])
      set('skate-result-value', `${valueText(value, challenge.unit)}${newRecord ? ' · новый рекорд' : ''}`)
      set('skate-result-target', medal < 3 ? `Следующая цель — ${valueText(challenge.tiers[medal], challenge.unit)}` : 'Высшая медаль получена.')
    },
    update(board: Skate, now: number) {
      const spot = skateSpots.find(entry => Math.hypot(board.x - entry.at[0], board.z - entry.at[1]) <= 48)
      const inYard = Math.hypot(board.x - southYard.x, board.z - southYard.z) < 44
      set('skate-location', spot?.name ?? (inYard ? southYard.name : 'Улицы Озерков'))
      set('skate-speed', String(Math.round(Math.abs(board.speed) * 3.6)))
      set('skate-score', String(session.score))
      set('skate-best', String(session.best))
      const { attempt, line, notice } = session
      attemptCard.hidden = !attempt
      if (attempt) {
        const { challenge } = attempt
        const seconds = Math.ceil(attempt.time)
        set('skate-attempt-name', challenge.name)
        set('skate-attempt-time', `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`)
        attemptCard.classList.toggle('urgent', seconds <= 10)
        set('skate-attempt-guide', instructions(challenge))
        set('skate-attempt-progress', attempt.value >= challenge.tiers[0] ? `${medals[medalFor(challenge, attempt.value)]} · ${valueText(attempt.value, challenge.unit)}`
          : `${valueText(attempt.value, challenge.unit)} из ${valueText(challenge.tiers[0], challenge.unit)}`)
      }
      lineCard.hidden = !line
      if (line) {
        set('skate-line-score', String(line.base))
        set('skate-line-multiplier', `×${session.multiplier}`)
        set('skate-line-tricks', line.tricks.slice(-4).map(({ label }) => label).join(' · '))
        lineWindow.value = line.remaining
      }
      balance.hidden = !board.manual
      if (board.manual) {
        indicator.style.left = `${50 + board.balance * 48}%`
        meter.setAttribute('aria-valuenow', String(Math.round(board.balance * 100)))
        set('skate-manual-distance', valueText(board.manualDistance, 'м'))
      }
      if (board.last !== lastTrick) {
        lastTrick = board.last
        lastUntil = lastTrick ? now + 1700 : 0
      }
      const label = notice?.text ?? (lastTrick && now < lastUntil ? `${lastTrick.label} +${lastTrick.points}` : '')
      set('skate-trick', label)
      soon.dataset.kind = notice?.kind ?? ''
      soon.hidden = !label
    },
  }
}
