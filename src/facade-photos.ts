import * as T from 'three'
import pel from './photos/22.jpg?inline'
import corner24 from './photos/24.jpg?inline'
import turanov from './photos/25.jpg?inline'
import grabbe from './photos/26.jpg?inline'
import insuranceWing from './photos/27-wing.jpg?inline'
import insuranceCourt from './photos/27-29-court.jpg?inline'
import pal from './photos/28.jpg?inline'
import house30 from './photos/30.jpg?inline'

type Point = readonly [number, number]
type FacadePhoto = {
  source: string
  corners: readonly [Point, Point, Point, Point]
}

// Wall numbers follow the simplified exterior rings in street.ts.
// Photograph coordinates are percentages from the upper left, clockwise from the top left.
export const facadePhotos: Partial<Record<string, Partial<Record<number, FacadePhoto>>>> = {
  'relation/5435162': { // Моховая, 22 / Пестеля, 12
    1: { source: pel, corners: [[1, 62], [44, 22], [44, 85], [1, 83]] },
    2: { source: pel, corners: [[44, 22], [53, 22], [53, 85], [44, 85]] },
    3: { source: pel, corners: [[53, 22], [99, 59], [99, 83], [53, 85]] },
  },
  'relation/2899420': { // Моховая, 24 / Пестеля, 19
    2: { source: corner24, corners: [[6, 49], [20, 40], [20, 82], [6, 81]] },
    3: { source: corner24, corners: [[20, 40], [48, 21], [49, 84], [20, 82]] },
    4: { source: corner24, corners: [[48, 21], [60, 22], [61, 84], [49, 84]] },
    5: { source: corner24, corners: [[60, 22], [95, 47], [97, 82], [61, 84]] },
  },
  'way/219269478': { // Моховая, 25 / Пестеля, 17
    1: { source: turanov, corners: [[49, 9], [81, 44], [83, 82], [50, 84]] },
    14: { source: turanov, corners: [[21, 41], [49, 9], [50, 84], [20, 82]] },
  },
  'relation/1399848': { // Моховая, 26
    4: { source: grabbe, corners: [[8, 45], [56, 2], [56, 88], [6, 89]] },
  },
  'relation/1399487': { // Моховая, 27, крыло со стороны парадного двора
    25: { source: insuranceWing, corners: [[5, 42], [73, 4], [73, 88], [3, 87]] },
  },
  'way/96731786': { // Моховая, 29, главный фасад за воротами
    3: { source: insuranceCourt, corners: [[32, 32], [86, 25], [86, 83], [32, 83]] },
  },
  'relation/1386554': { // Моховая, 28
    14: { source: pal, corners: [[16, 44], [66, 4], [70, 90], [15, 88]] },
  },
  'way/96148859': { // Моховая, 30
    7: { source: house30, corners: [[21, 39], [76, 2], [81, 79], [20, 79]] },
  },
}

const textures = new Map<string, Promise<T.Texture | undefined>>()

export function attachFacadePhoto(wall: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>, photo: FacadePhoto) {
  const { source, corners: [topLeft, topRight, bottomRight, bottomLeft] } = photo
  let loading = textures.get(source)
  if (!loading) {
    loading = new T.TextureLoader().loadAsync(source).then(texture => {
      texture.colorSpace = T.SRGBColorSpace
      texture.anisotropy = 4
      return texture
    }, () => undefined)
    textures.set(source, loading)
  }

  void loading.then(texture => {
    if (!texture) return

    // A homography maps the rectangular wall to the four points in the oblique photo.
    const [x0, y0] = topLeft, [x1, y1] = topRight
    const [x2, y2] = bottomRight, [x3, y3] = bottomLeft
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3
    const determinant = dx1 * dy2 - dx2 * dy1
    const g = (dx3 * dy2 - dx2 * dy3) / determinant
    const h = (dx1 * dy3 - dx3 * dy1) / determinant
    const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3
    const c = y1 - y0 + g * y1, d = y3 - y0 + h * y3
    const { width, height } = wall.geometry.parameters
    const geometry = new T.PlaneGeometry(width, height, 24, 16)
    const uv = geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = 1 - uv.getY(i)
      const scale = 100 * (1 + g * u + h * v)
      uv.setXY(i, (a * u + b * v + x0) / scale, 1 - (c * u + d * v + y0) / scale)
    }
    wall.geometry.dispose()
    wall.geometry = geometry
    wall.material.map?.dispose()
    wall.material.map = texture
    wall.material.emissive.set('#ffffff')
    wall.material.emissiveMap = texture
    wall.material.emissiveIntensity = .16
    wall.material.needsUpdate = true
    wall.name = 'Facade photograph'
  })
}
