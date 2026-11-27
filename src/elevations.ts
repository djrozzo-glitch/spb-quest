export type Head = 'rectangle' | 'segment' | 'round'
export type Crown = 'lintel' | 'triangle' | 'arch' | 'alternating'
export type Storey = {
  sill: number
  width: number
  height: number
  head?: Head
  crown?: Crown
  casing?: number
  apron?: boolean
  axes?: readonly number[]
}
export type Door = { axis: number; width: number; height: number; head?: Head; iron?: boolean; number?: string }
export type Balcony = { axis: number; sill: number; width: number; depth?: number; brackets?: 'griffins' }
export type Pilaster = { axis: number; from: number; to: number; width: number; pier?: boolean }
type Palette = { wall: string; lower: string; trim: string; plinth: string; sash: string; roof: string }
type Face = {
  axes: readonly number[]
  doors?: readonly Door[]
  balconies?: readonly Balcony[]
  pilasters?: readonly Pilaster[]
  cartouches?: readonly { axis: number; y: number; size: number; star?: boolean }[]
  cupola?: boolean
  quoins?: boolean
}
export type Elevation = {
  address: string
  height: number
  palette: Palette
  lowerTop: number
  rustication?: number
  upperRustication?: number
  dentils?: number
  bands: readonly number[]
  storeys: readonly Storey[]
} & Face

type Building = Omit<Elevation, keyof Face> & { faces: Record<number, Face> }

const bays = (count: number, margin = .035) =>
  Array.from({ length: count }, (_, index) => count === 1 ? .5 : margin + (1 - margin * 2) * index / (count - 1))

// Positions are fractions of each surveyed frontage. Opening dimensions, heights and profiles are in metres.
const buildings: Record<string, Building> = {
  'relation/5435162': {
    address: '22', height: 17.4, lowerTop: 3.9, rustication: .48, dentils: .64,
    palette: { wall: '#b9a181', lower: '#aa9678', trim: '#c8b599', plinth: '#766a5e', sash: '#635748', roof: '#59554c' },
    bands: [3.88, 8.05, 12.05],
    storeys: [
      { sill: .64, width: 1.24, height: 2.68, head: 'round', casing: .10 },
      { sill: 4.67, width: 1.32, height: 2.51, crown: 'alternating', casing: .16 },
      { sill: 8.78, width: 1.28, height: 2.38, head: 'segment', crown: 'lintel', casing: .14, apron: true },
      { sill: 12.85, width: 1.31, height: 2.38, casing: .10 },
    ],
    faces: {
      1: { axes: bays(18), quoins: true, doors: [{ axis: .49, width: 2.72, height: 3.6, head: 'round', iron: true }], balconies: [{ axis: .65, sill: 4.6, width: 3.35, brackets: 'griffins' }] },
      2: { axes: [.5], doors: [{ axis: .5, width: 1.75, height: 3.37, head: 'round' }], quoins: true },
      3: { axes: bays(17), quoins: true, doors: [{ axis: .58, width: 2.60, height: 3.56, head: 'round', iron: true }], balconies: [{ axis: .13, sill: 8.72, width: 4.7, brackets: 'griffins' }] },
    },
  },
  'relation/2899420': {
    address: '24', height: 18.1, lowerTop: 3.15,
    palette: { wall: '#c6c2ad', lower: '#b7b3a3', trim: '#918778', plinth: '#726e63', sash: '#5d5649', roof: '#5f5144' },
    bands: [3.14, 7.12, 10.76, 14.4],
    storeys: [
      { sill: .42, width: 1.24, height: 2.19, casing: .075 },
      { sill: 3.74, width: 1.27, height: 2.68, crown: 'lintel', casing: .12 },
      { sill: 7.77, width: 1.20, height: 2.27, head: 'segment', crown: 'arch', casing: .12 },
      { sill: 11.51, width: 1.17, height: 2.26, crown: 'lintel', casing: .10 },
      { sill: 15.12, width: 1.16, height: 2.12, casing: .072 },
    ],
    faces: {
      2: { axes: bays(7, .071), doors: [{ axis: .43, width: 1.28, height: 2.41 }] },
      3: { axes: bays(7, .071), doors: [{ axis: .31, width: 1.22, height: 2.39 }], balconies: [{ axis: .21, sill: 11.45, width: 1.96 }] },
      4: { axes: [.52], balconies: [{ axis: .52, sill: 3.73, width: 1.95 }, { axis: .52, sill: 7.76, width: 2.0 }, { axis: .52, sill: 11.5, width: 2.02 }] },
      5: { axes: bays(12, .039), doors: [{ axis: .27, width: 1.73, height: 2.63 }, { axis: .83, width: 1.23, height: 2.51 }] },
    },
  },
  'way/219269478': {
    address: '25', height: 17.65, lowerTop: 3.78, rustication: .43, upperRustication: .64, dentils: .67,
    palette: { wall: '#ae9471', lower: '#a39175', trim: '#bfa887', plinth: '#756b5b', sash: '#564c3f', roof: '#5b5042' },
    bands: [3.77, 7.88, 12.42],
    storeys: [
      { sill: .64, width: 1.14, height: 2.53, head: 'segment', casing: .16 },
      { sill: 4.55, width: 1.21, height: 2.48, crown: 'triangle', casing: .20, apron: true },
      { sill: 8.63, width: 1.31, height: 2.74, head: 'segment', crown: 'arch', casing: .20, apron: true },
      { sill: 13.13, width: 1.21, height: 2.78, casing: .20 },
    ],
    faces: {
      1: { axes: bays(14, .042), quoins: true, doors: [{ axis: .59, width: 2.63, height: 3.47, head: 'round', iron: true }], pilasters: [{ axis: .06, from: 12.4, to: 17.1, width: .45 }, { axis: .91, from: 12.4, to: 17.1, width: .45 }] },
      14: { axes: bays(10, .054), quoins: true, doors: [{ axis: .24, width: 1.48, height: 3.19 }], balconies: [{ axis: .13, sill: 4.48, width: 2.3 }, { axis: .13, sill: 8.6, width: 2.3 }] },
    },
  },
  'relation/1399848': {
    // 1913–1914 elevation, TsGIA 513/102/4268, folios 172–178. Cornice scaled to the mapped frontage.
    address: '26', height: 19.85, lowerTop: 8.07, rustication: .42, dentils: .52,
    palette: { wall: '#c48a5d', lower: '#8c8980', trim: '#c8bda8', plinth: '#696861', sash: '#554c3d', roof: '#666259' },
    bands: [3.55, 7.66, 8.12],
    storeys: [
      { sill: .73, width: 1.30, height: 1.89, head: 'segment', casing: .068 },
      { sill: 4.42, width: 1.39, height: 2.03, casing: .10 },
      { sill: 8.32, width: 1.43, height: 2.68, head: 'segment', crown: 'arch', casing: .13, apron: true },
      { sill: 12.55, width: 1.42, height: 2.77, casing: .095 },
      { sill: 16.68, width: 1.36, height: 2.18, casing: .08 },
    ],
    faces: {
      4: {
        axes: [.031, .08, .129, .184, .24, .286, .336, .384, .431, .481, .532, .581, .638, .687, .736, .784, .833, .879, .924, .968],
        doors: [{ axis: .514, width: 3.0, height: 3.49, head: 'segment', iron: true, number: '26' }, { axis: .16, width: 1.32, height: 2.65 }, { axis: .748, width: 1.28, height: 2.72 }],
        cartouches: [{ axis: .211, y: 12.59, size: 1.17 }, { axis: .504, y: 12.61, size: 1.50 }, { axis: .766, y: 12.59, size: 1.13 }],
      },
    },
  },
  'relation/1399487': {
    address: '27', height: 15.85, lowerTop: 3.73, rustication: .33, dentils: .54,
    palette: { wall: '#aa674f', lower: '#ac9d87', trim: '#c9bca6', plinth: '#7b6d60', sash: '#5c4e3d', roof: '#62594d' },
    bands: [3.71, 7.33, 11.31],
    storeys: [
      { sill: .65, width: 1.08, height: 2.47, head: 'segment', casing: .12 },
      { sill: 4.36, width: 1.32, height: 2.39, crown: 'alternating', casing: .16, apron: true },
      { sill: 8.04, width: 1.25, height: 2.47, head: 'segment', casing: .16 },
      { sill: 11.98, width: 1.25, height: 2.46, crown: 'arch', casing: .14 },
    ],
    faces: {
      25: { axes: [.064, .184, .298, .419, .524, .644, .755, .883, .95], pilasters: [{ axis: .23, from: 3.74, to: 14.98, width: .46, pier: true }, { axis: .82, from: 3.74, to: 14.98, width: .47, pier: true }], quoins: true },
      26: { axes: bays(23), quoins: true, doors: [{ axis: .315, width: 2.77, height: 3.55, head: 'round', iron: true }] },
    },
  },
  'way/96731786': {
    address: '27–29, курдонёр', height: 17.05, lowerTop: 4.0, rustication: .34, dentils: .60,
    palette: { wall: '#ad736a', lower: '#ac9f8a', trim: '#d2c4b0', plinth: '#756f63', sash: '#615445', roof: '#64695e' },
    bands: [3.92, 7.98, 12.17],
    storeys: [
      { sill: .54, width: 1.10, height: 2.77, head: 'round', casing: .14 },
      { sill: 4.65, width: 1.28, height: 2.55, head: 'segment', casing: .16, apron: true },
      { sill: 8.74, width: 1.35, height: 2.69, crown: 'alternating', casing: .18, apron: true },
      { sill: 12.91, width: 1.29, height: 2.6, head: 'segment', crown: 'lintel', casing: .15 },
    ],
    faces: {
      1: { axes: [.5], quoins: true },
      2: { axes: [.20, .51, .82] },
      3: {
        axes: [.06, .172, .287, .394, .5, .606, .713, .828, .94],
        doors: [{ axis: .5, width: 2.62, height: 3.72, head: 'round', iron: true }],
        pilasters: [{ axis: .344, from: 4.05, to: 16.41, width: .39 }, { axis: .447, from: 4.05, to: 16.41, width: .31 }, { axis: .553, from: 4.05, to: 16.41, width: .31 }, { axis: .656, from: 4.05, to: 16.41, width: .39 }],
        balconies: [{ axis: .5, sill: 8.64, width: 6.55, depth: .73 }], cupola: true,
      },
      4: { axes: [.5], quoins: true },
      5: { axes: [.27, .75] },
      49: { axes: [.5] },
    },
  },
  'way/156427618': {
    // Southern wing enclosing the garden. Proportions are derived from the courtyard views.
    address: '27–29, южный флигель', height: 13.8, lowerTop: 4.0, rustication: .37, dentils: .56,
    palette: { wall: '#a87b68', lower: '#b3a48c', trim: '#ccc1ac', plinth: '#786e60', sash: '#645544', roof: '#64574c' },
    bands: [3.92, 8.80],
    storeys: [
      { sill: .87, width: 1.03, height: 2.33, head: 'segment', casing: .116 },
      { sill: 4.80, width: 1.26, height: 2.86, head: 'segment', crown: 'lintel', casing: .18, apron: true },
      { sill: 9.48, width: 1.24, height: 2.69, head: 'round', casing: .14 },
    ],
    faces: {
      8: { axes: bays(6, .085), quoins: true },
      9: { axes: [.2, .5, .79], quoins: true },
      10: { axes: [.5] },
      11: { axes: [.24, .52, .80], pilasters: [{ axis: .10, from: 4.0, to: 13.15, width: .41, pier: true }, { axis: .92, from: 4.0, to: 13.15, width: .41, pier: true }] },
      12: { axes: [.5] },
      13: { axes: bays(8, .06), doors: [{ axis: .79, width: 2.55, height: 3.58, head: 'round', iron: true }] },
      14: { axes: [.52] },
      16: { axes: [.17, .5, .83] },
    },
  },
  'relation/1386554': {
    address: '28', height: 19.0, lowerTop: 4.11, rustication: .38, dentils: .53,
    palette: { wall: '#aa6350', lower: '#b59a76', trim: '#c5a688', plinth: '#796c5c', sash: '#5c4939', roof: '#5e554b' },
    bands: [4.1, 7.99, 11.94, 15.63],
    storeys: [
      { sill: .65, width: 1.23, height: 2.59, head: 'segment', casing: .14 },
      { sill: 4.79, width: 1.38, height: 2.49, crown: 'arch', casing: .17, apron: true },
      { sill: 8.59, width: 1.31, height: 2.51, head: 'segment', crown: 'triangle', casing: .17 },
      { sill: 12.61, width: 1.27, height: 2.31, crown: 'lintel', casing: .14 },
      { sill: 16.22, width: 1.20, height: 1.78, casing: .11, axes: [.042, .116, .192, .269, .347, .422, .577, .653, .731, .808, .884, .958] },
    ],
    faces: {
      14: {
        axes: bays(13, .042), quoins: true,
        doors: [{ axis: .934, width: 2.73, height: 3.8, head: 'round', iron: true }, { axis: .5, width: 1.67, height: 3.23, head: 'segment' }],
        balconies: [{ axis: .271, sill: 8.54, width: 2.43 }, { axis: .729, sill: 8.54, width: 2.43 }],
        pilasters: [.009, .232, .309, .691, .768, .991].map(axis => ({ axis, from: 4.14, to: 15.18, width: .39, pier: true })),
        cartouches: [{ axis: .5, y: 17.04, size: 1.41, star: true }],
      },
    },
  },
  'way/96148859': {
    address: '30', height: 15.6, lowerTop: 3.57, rustication: .57,
    palette: { wall: '#ae7668', lower: '#966658', trim: '#b59a84', plinth: '#74665b', sash: '#55493c', roof: '#5e5148' },
    bands: [3.56, 14.87],
    storeys: [
      { sill: .56, width: 1.19, height: 2.48, casing: .093 },
      { sill: 4.42, width: 1.22, height: 2.26, casing: .086 },
      { sill: 8.03, width: 1.25, height: 2.31, casing: .086 },
      { sill: 11.7, width: 1.19, height: 2.19, casing: .086 },
    ],
    faces: {
      7: { axes: bays(13, .044), doors: [{ axis: .44, width: 2.48, height: 3.34, head: 'segment' }, { axis: .81, width: 1.31, height: 2.99 }] },
    },
  },
}

export function buildingElevation(id: string, edge: number): Elevation | undefined {
  const building = buildings[id]
  const face = building?.faces[edge]
  if (!face) return undefined
  return { ...building, ...face }
}
