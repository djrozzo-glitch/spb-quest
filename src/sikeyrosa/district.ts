import snapshot from './osm.json'
import { groundPassages, insidePassage } from './building-passages'

export type Point = readonly [number, number]
export type Area = { id: string; kind: string; rings: Point[][]; name?: string }
export type Building = Area & {
  name?: string; number?: string; street?: string; levels?: number; height?: number
  material?: string; colour?: string; roof?: string
}
export type Line = { id: string; kind: string; name?: string; points: Point[]; width?: number; height?: number; fenceType?: string }
export type MapPoint = { id: string; kind: string; at: Point; name?: string; width?: number }
type District = {
  retrieved: string; bounds: [number, number, number, number]
  buildings: Building[]; areas: Area[]; lines: Line[]; points: MapPoint[]
}

export const district = snapshot as unknown as District

export function inside([x, z]: Point, ring: readonly Point[]) {
  let result = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j]
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) result = !result
  }
  return result
}

export function inArea(point: Point, rings: readonly Point[][]) {
  return inside(point, rings[0]) && !rings.slice(1).some(hole => inside(point, hole))
}

export function extent(points: readonly Point[]): [number, number, number, number] {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const [x, z] of points) {
    x0 = Math.min(x0, x); z0 = Math.min(z0, z)
    x1 = Math.max(x1, x); z1 = Math.max(z1, z)
  }
  return [x0, z0, x1, z1]
}

export const buildingPassages = groundPassages(district.buildings,district.lines,inArea,district.bounds)

const blockers = [...district.buildings.filter(b => b.kind !== 'roof' && b.kind !== 'canopy'),
  ...district.areas.filter(a => a.kind === 'water')]
  .map(item => ({ rings: item.rings, bounds: extent(item.rings[0]), passages: buildingPassages.get(item.id) ?? [] }))

export function isBlocked(x: number, z: number, y = 0, radius = .29) {
  const [left, north, right, south] = district.bounds
  if (x < left || x > right || z < north || z > south) return true
  return blockers.some(({ rings, passages, bounds: [x0, z0, x1, z1] }) =>
    x >= x0 - radius && x <= x1 + radius && z >= z0 - radius && z <= z1 + radius &&
    ([[x,z],[x + radius, z], [x - radius, z], [x, z + radius], [x, z - radius]] as Point[])
      .some(point => inArea(point, rings) && !passages.some(p => y + (radius >= .25 ? 1.18 : 0) < p.height && insidePassage(p,point))))
}

export type Stage = {
  place: string; label: string; at: Point; clue: string; title: string; story: string; take: string; item: string
  question?: string; options?: readonly string[]; answer?: number; hint?: string
}

function object(id: string, offset: Point = [0, 0]): Point {
  const point = district.points.find(p => p.id === 'node/' + id)
  if (!point) throw new Error('Missing OpenStreetMap landmark ' + id)
  return [point.at[0] + offset[0], point.at[1] + offset[1]]
}

export const stages: readonly Stage[] = [
  {
    place: 'Метро «Озерки»', label: 'МЕТРО · ОЗЕРКИ', at: object('667330910', [-1.7, -6.4]),
    clue: 'Подойди к выходу из метро «Озерки». У входа горит оранжевый фонарь.',
    title: 'Пустой футляр',
    story: 'У газетного киоска возле метро оставили футляр от кассеты. На вкладыше написано «Сторона Б». Из пустого футляра донеслось три удара. Кто-то разделил запись на две части. Первую оставили у остановки за перекрёстком с Есенина, вторую — у школы.',
    take: 'Взять футляр', item: 'Вкладыш с пометкой «Сторона Б»',
  },
  {
    place: 'Перекрёсток с Есенина', label: 'УЛ. ЕСЕНИНА · СИКЕЙРОСА', at: object('2381893442'),
    clue: 'От метро выйди к началу Сикейроса у Энгельса, затем иди на восток. Ищи остановку за перекрёстком с Есенина.',
    title: 'Первая запись',
    story: 'На остановке ждёт человек с дисками и кассетами. Чтобы не перепутать адресата, он просит назвать поперечную улицу. Сверься с табличкой на остановке или с картой.',
    question: 'Как называется поперечная улица?',
    options: ['Луначарского', 'Есенина', 'Художников'], answer: 1,
    hint: 'Название есть на табличке остановки и на карте.',
    take: 'Взять первую запись', item: 'Сторона А · ритм',
  },
  {
    place: 'Остановка «Школа»', label: 'СИКЕЙРОСА · ШКОЛА', at: object('2381893209'),
    clue: 'Продолжай идти по Сикейроса на восток. Вторая запись ждёт у остановки с табличкой «Школа».',
    title: 'Вторая запись',
    story: 'Под скамейкой лежит конверт со второй записью. Мелодию на мгновение перекрывает шелест веток. На конверте написано «Если дошёл до школы, дальше прямо до Художников. Встречаемся у „Сосновского“».',
    take: 'Взять вторую запись', item: 'Сторона Б · мелодия',
  },
  {
    place: 'Проспект Художников', label: 'ПР. ХУДОЖНИКОВ · СОСНОВСКИЙ', at: object('1030287380'),
    clue: 'Дойди до проспекта Художников. Последняя точка у остановки рядом с «Сосновским».',
    title: 'Подпись на кассете',
    story: 'Обе записи на месте. Осталось подписать кассету маршрутом, по которому ты её собрал.',
    question: 'Какой маршрут записать на вкладыше?',
    options: ['Художников → Есенина → Озерки', 'Озерки → Школа → Есенина', 'Озерки → Есенина → Художников'], answer: 2,
    hint: 'Открой записку и проверь, откуда ты вышел и где закончил путь.',
    take: 'Подписать кассету', item: 'Кассета «Сикейроса»',
  },
]

export const spawn: Point = [12.9, -307.4]
