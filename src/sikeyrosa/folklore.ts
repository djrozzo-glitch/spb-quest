import type { Point } from './district'

export type Creature = 'domovoi' | 'leshy' | 'waterman' | 'conductor'
export type Sighting = { kind: Creature; at: Point; height: number; drift?: number }

export type Tale = {
  kind: Creature
  name: string
  place: string
  at: Point
  figure: Sighting
  cue: string
  line: string
  note: string
}

export const tales: readonly Tale[] = [
  {
    kind: 'conductor', name: 'Кондуктор без вагона', place: 'Площадка перед метро «Озерки»',
    at: [-5, -313], figure: { kind: 'conductor', at: [-5, -313], height: 1.7 },
    cue: 'У киоска щёлкает компостер.',
    line: 'Последний уже ушёл. Если найдёшь кассету у киоска, вслушайся в стук. Два коротких, один длинный. Так мне из пустого вагона отвечали.',
    note: 'У метро кондуктор узнал ритм, который кто-то отстукивал в пустом вагоне.',
  },
  {
    kind: 'domovoi', name: 'Домовой', place: 'Двор дома № 7, корпус 1',
    at: [219, 8.5], figure: { kind: 'domovoi', at: [219, 9.8], height: .93 },
    cue: 'Кто-то звенит ключами у парадной.',
    line: 'Сначала всегда стучали дважды. Сегодня я услышал третий стук из незапертой квартиры. Мелодию убрали в конверт и понесли к школе. Туда и иди.',
    note: 'Домовой видел, как конверт с мелодией унесли к школе.',
  },
  {
    kind: 'leshy', name: 'Леший', place: 'Деревья за остановкой «Школа»',
    at: [889, -63], figure: { kind: 'leshy', at: [888, -61.5], height: 2.46 },
    cue: 'В стороне от остановки слышен треск веток.',
    line: 'На стороне Б и моё есть. Помнишь паузу перед последней нотой? Это я перестал дышать. Когда включишь запись, послушай, что слышно в этой паузе.',
    note: 'Леший попросил прислушаться к паузе перед последней нотой.',
  },
  {
    kind: 'waterman', name: 'Водяной', place: 'Верхнее Суздальское озеро',
    at: [-309, -342], figure: { kind: 'waterman', at: [-316, -341], height: 1.62 },
    cue: 'На тихой воде поднимаются круги.',
    line: 'Утром сюда уронили кассету. Мы её не тронули, только выслушали. А голос в конце был не из кассеты. Он ответил с того берега.',
    note: 'Водяной на Суздальском озере слышал ответ с противоположного берега.',
  },
]

export const straySpirits: readonly Sighting[] = [
  { kind: 'domovoi', at: [-25, -320], height: .84, drift: .45 },
  { kind: 'domovoi', at: [65, 13], height: .94, drift: .6 },
  { kind: 'domovoi', at: [213, -21], height: .77, drift: .45 },
  { kind: 'domovoi', at: [432, -61], height: .91, drift: .52 },
  { kind: 'domovoi', at: [718, -80], height: .85, drift: .46 },
  { kind: 'domovoi', at: [1166, -145], height: .90, drift: .54 },
  { kind: 'leshy', at: [325, -63], height: 2.6, drift: .54 },
  { kind: 'leshy', at: [594, -112], height: 2.7, drift: .75 },
  { kind: 'leshy', at: [766, -50], height: 2.4, drift: .6 },
  { kind: 'leshy', at: [1125, -100], height: 2.58, drift: .43 },
  { kind: 'leshy', at: [-301, -351], height: 2.48, drift: .72 },
  { kind: 'conductor', at: [43, -233], height: 1.64, drift: 3.8 },
  { kind: 'conductor', at: [425, -40], height: 1.7, drift: 2.6 },
  { kind: 'conductor', at: [1219, -129], height: 1.68, drift: 3.4 },
  { kind: 'waterman', at: [-346, -333], height: 1.26, drift: .72 },
  { kind: 'waterman', at: [-354, -235], height: 1.36, drift: .82 },
  { kind: 'waterman', at: [-384, -399], height: 1.16, drift: .56 },
]
