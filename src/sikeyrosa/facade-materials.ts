/// <reference types="vite/client" />
import * as T from 'three'
import { canvasTexture, randomSeed } from '../facade'
import type { Building } from './district'
import masonryUrl from './assets/leningrad-masonry.jpg?inline'
import fittingsUrl from './assets/leningrad-fittings.jpg?inline'

type Surface = 'concrete' | 'aggregate' | 'silicate' | 'brick'
type Layout = 'ship' | 'panel' | 'tower' | 'brick' | 'civic' | 'shop' | 'metro' | 'service' | 'plain'
type Finish = { surface: Surface; color: string; trim: string; bay: number }

const finishes: Record<Layout, Finish> = {
  ship: { surface: 'concrete', color: '#c5c4b9', trim: '#c8c8bc', bay: 3.18 },
  panel: { surface: 'concrete', color: '#b2aaa0', trim: '#afaba2', bay: 3.24 },
  tower: { surface: 'aggregate', color: '#afa697', trim: '#bcb4a7', bay: 3.16 },
  brick: { surface: 'brick', color: '#a59592', trim: '#a89c8b', bay: 3.25 },
  civic: { surface: 'silicate', color: '#b4ac9e', trim: '#bfb9a8', bay: 3.55 },
  shop: { surface: 'concrete', color: '#a29a87', trim: '#8f877a', bay: 3.9 },
  metro: { surface: 'concrete', color: '#a5a29d', trim: '#858584', bay: 2.5 },
  service: { surface: 'silicate', color: '#a99e8b', trim: '#8c8478', bay: 3.0 },
  plain: { surface: 'concrete', color: '#b3aca0', trim: '#9d9488', bay: 3.0 },
}
const palettes = [
  ['#fff0d6', '#d2a391', '#8e6556', '#f4d0a6'],
  ['#dfebdf', '#8eb8ad', '#6c8c7d', '#bdd4b6'],
  ['#e7e4ea', '#a8b8ce', '#748ba1', '#c4cbd7'],
  ['#f5dcca', '#c49383', '#916960', '#e7ada7'],
  ['#e9ecdb', '#c0bd8e', '#807d58', '#d4c985'],
  ['#ffe7c2', '#d9ac68', '#aa784f', '#ecd49c'],
  ['#ddd9d2', '#b6a48c', '#777176', '#d5baad'],
  ['#efeded', '#c3ada0', '#7b8f91', '#abc6bf'],
] as const
const quadrant: Record<Surface, readonly [number, number]> = {
  concrete: [0, 0], aggregate: [1, 0], silicate: [0, 1], brick: [1, 1],
}

const shopKinds = new Set(['retail', 'store', 'commercial', 'pavilion', 'supermarket'])
const civicKinds = new Set(['school', 'hospital', 'kindergarten', 'college', 'public', 'civic', 'sports_centre'])
const serviceKinds = new Set(['garage', 'garages', 'service', 'shed', 'kiosk', 'warehouse', 'guardhouse', 'toilets', 'shelter'])

// Сикейроса, 2 и 7 к. 1 — дома серии 1ЛГ-600А.
const shipIds = new Set(['way/23375369', 'way/23376163'])

export function facadeLayout(building: Building): Layout {
  const { kind, material } = building
  if (kind === 'train_station') return 'metro'
  if (shopKinds.has(kind)) return 'shop'
  if (civicKinds.has(kind)) return 'civic'
  if (serviceKinds.has(kind)) return 'service'
  if (kind === 'roof' || kind === 'canopy') return 'plain'
  if (shipIds.has(building.id)) return 'ship'
  if (material === 'brick' || building.id === 'relation/3082233') return 'brick'
  return (building.levels ?? 0) >= 13 ? 'tower' : 'panel'
}

export function buildingSeed(id: string) {
  let seed = 2166136261
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619)
  return seed >>> 0
}

function loadSurface(url: string) {
  const image = new Image()
  return new Promise<HTMLImageElement | undefined>(resolve => {
    image.onload = () => resolve(image)
    image.onerror = () => resolve(undefined)
    image.src = url
  })
}

function sample(ctx: CanvasRenderingContext2D, image: HTMLImageElement, col: number, row: number,
  x: number, y: number, width: number, height: number) {
  const swatch = image.width / 2
  ctx.drawImage(image, col * swatch + 6, row * swatch + 6, swatch - 12, swatch - 12, x, y, width, height)
}

function gradient(ctx: CanvasRenderingContext2D, x: number, y: number, right: number, bottom: number, from: string, to: string) {
  const fill = ctx.createLinearGradient(x, y, right, bottom)
  fill.addColorStop(0, from)
  fill.addColorStop(1, to)
  return fill
}

const tileSize = 256
const tiles = 4
const atlasSize = tileSize * tiles

function wall(ctx: CanvasRenderingContext2D, finish: Finish, rng: () => number, image?: HTMLImageElement) {
  ctx.fillStyle = finish.color
  ctx.fillRect(0, 0, tileSize, tileSize)
  if (image) {
    const [col, row] = quadrant[finish.surface]
    const swatch = image.width / 2
    const brick = finish.surface === 'silicate' || finish.surface === 'brick'
    // Two masonry samples per bay keep the visible courses close to the real brick scale.
    ctx.globalAlpha = .89
    if (brick) {
      for (const x of [0, 128]) for (const y of [0, 128]) {
        sample(ctx, image, col, row, x, y, 128, 128)
      }
    } else {
      const span = swatch * .81
      const room = swatch - span - 14
      ctx.drawImage(image, col * swatch + 7 + rng() * room, row * swatch + 7 + rng() * room, span, span, 0, 0, 256, 256)
    }
    ctx.globalAlpha = 1
  }
  ctx.fillStyle = gradient(ctx, 0, 0, 80, 256, '#4b404222', '#f4ece509')
  ctx.fillRect(0, 0, 256, 256)
  const streak = 22 + rng() * 174
  ctx.fillStyle = gradient(ctx, streak, 0, streak + 50, 0, '#443b3e19', '#443b3e00')
  ctx.fillRect(streak, 0, 50, 256)
}

function windowPane(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  trim: string, rng: () => number, commercial: boolean, image?: HTMLImageElement) {
  ctx.fillStyle = gradient(ctx, x, y - 8, x + 9, y + h + 7, '#313336', '#635c54c9')
  ctx.fillRect(x - 7, y - 7, w + 14, h + 13)
  ctx.fillStyle = trim
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4)
  const night = !commercial && rng() > .96
  ctx.fillStyle = night
    ? gradient(ctx, x, y, x + w, y + h, '#a27c59', '#655246')
    : gradient(ctx, x, y, x + 20, y + h, '#70808a', '#252a31')
  ctx.fillRect(x, y, w, h)

  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  if (image) {
    const crop = image.width * .37
    const margin = image.width / 2 - crop - 12
    const sourceX = 6 + rng() * margin
    const sourceY = 6 + rng() * margin
    ctx.save()
    if (rng() > .5) {
      ctx.translate(2 * x + w, 0)
      ctx.scale(-1, 1)
    }
    ctx.globalAlpha = night ? .28 : .56 + rng() * .23
    ctx.drawImage(image, sourceX, sourceY, crop, crop, x, y, w, h)
    ctx.restore()
  } else if (!night) {
    ctx.fillStyle = '#ebddd012'
    ctx.beginPath()
    ctx.moveTo(x, y + h * .06); ctx.lineTo(x + w, y + h * .22)
    ctx.lineTo(x + w, y + h * .49); ctx.lineTo(x, y + h * .32)
    ctx.fill()
    ctx.fillStyle = '#25232a46'
    ctx.fillRect(x, y + h * (.63 + rng() * .16), w, h * .4)
  }
  if (!commercial && rng() > .43) {
    const curtain = (rng() > .56 ? '#ddd4b8' : '#b0a2a0') + (night ? 'c4' : '6b')
    const cw = w * (.1 + rng() * .29)
    const cx = rng() > .5 ? x : x + w - cw
    ctx.fillStyle = curtain
    ctx.fillRect(cx, y + 2, cw, h - 3)
    if (image) {
      ctx.globalAlpha = .45
      sample(ctx, image, 1, 0, cx, y + 2, cw, h - 3)
      ctx.globalAlpha = 1
    }
  }
  ctx.restore()
  ctx.fillStyle = '#25252995'
  ctx.fillRect(x, y, w, 3)
  ctx.fillRect(x, y, 3, h)
  ctx.fillStyle = commercial ? '#888780' : trim
  const sash = x + w * (commercial ? .5 : .3 + rng() * .32)
  ctx.fillRect(sash, y, commercial ? 3 : 4, h)
  if (!commercial && rng() > .39) ctx.fillRect(x, y + h * .24, w, 3)
  ctx.fillStyle = '#ece6d570'
  ctx.fillRect(sash + 1, y, 1, h)
  ctx.fillStyle = '#332e3380'
  ctx.fillRect(x - 9, y + h + 6, w + 19, 4)
  ctx.fillStyle = trim
  ctx.fillRect(x - 9, y + h + 2, w + 19, 4)
}

const windows: Partial<Record<Layout, { width: number; y: number; height: number }>> = {
  ship: { width: 161, y: 69, height: 85 },
  civic: { width: 165, y: 54, height: 119 },
  brick: { width: 113, y: 54, height: 119 },
  tower: { width: 136, y: 54, height: 115 },
  panel: { width: 136, y: 54, height: 119 },
}
export function upperWindow(layout: Layout) {
  return windows[layout]
}

function paintBay(ctx: CanvasRenderingContext2D, layout: Layout, finish: Finish, row: number, column: number,
  colorVariant: number, masonry?: HTMLImageElement, fittings?: HTMLImageElement, blank = false) {
  const seed = 702 + column * 291 + row * 419 + colorVariant * 319
  const rng = randomSeed(seed)
  wall(ctx, finish, randomSeed(seed + 807), masonry)
  const ground = row === 0
  const ship = layout === 'ship'
  const commercial = layout === 'shop' || layout === 'metro'
  const brick = finish.surface === 'silicate' || finish.surface === 'brick'
  if (colorVariant) {
    ctx.fillStyle = colorVariant === 1 ? '#ad886b38' : '#6b819435'
    ctx.fillRect(0, 0, 256, 256)
  }
  if (row === 3 && !commercial && rng() > .52) {
    ctx.fillStyle = '#ece3d05a'
    ctx.fillRect(0, 8, 256, 5)
    ctx.fillStyle = '#3e4c4a48'
    ctx.fillRect(0, 13, 256, 15)
  }
  if (!brick) {
    ctx.fillStyle = '#534f5065'
    ctx.fillRect(0, 0, 256, 2.5)
    if (!ship) ctx.fillRect(0, 0, 2.5, 256)
    ctx.fillStyle = '#f5ebe43d'
    ctx.fillRect(0, 2.5, 256, 1.5)
  }
  if (ship && !ground) {
    ctx.fillStyle = '#504e4d2c'
    ctx.fillRect(0, 53, 256, 101)
    ctx.fillStyle = '#b5b2a9bf'
    ctx.fillRect(0, 155, 256, 20)
    ctx.fillStyle = '#ddd9c88c'
    ctx.fillRect(0, 176, 256, 3)
  }
  if (layout === 'plain') return
  if (ground) {
    const plinth = commercial ? 220 : 226
    ctx.fillStyle = '#423c3c6b'
    ctx.fillRect(0, plinth, 256, 256 - plinth)
    ctx.fillStyle = '#29272b78'
    ctx.fillRect(0, plinth - 2, 256, 2)
    if (!commercial) {
      ctx.fillStyle = gradient(ctx, 0, 143, 0, 256, '#4a403600', '#3c30305a')
      ctx.fillRect(0, 143, 256, 113)
    }
  }
  if (blank) return
  if (layout === 'service') {
    if (column !== 0 && column !== 2) return
    ctx.fillStyle = '#383535'
    ctx.fillRect(25, 67, 206, 173)
    ctx.fillStyle = gradient(ctx, 26, 72, 214, 234, '#77716b', '#635447')
    ctx.fillRect(31, 74, 194, 161)
    ctx.fillStyle = '#3f3c38'
    ctx.fillRect(127, 73, 3, 162)
    return
  }
  if (commercial) {
    if (layout === 'metro' && !ground) {
      // The original entrance hall has a dark glazed band below a deep solid fascia.
      ctx.fillStyle = '#625f5a31'
      ctx.fillRect(0, 0, 256, 256)
      ctx.fillStyle = '#726c649b'
      ctx.fillRect(0, 234, 256, 14)
    } else {
      const width = layout === 'metro' ? 228 : 207
      windowPane(ctx, (256 - width) / 2, 34, width, ground ? 184 : 161, finish.trim, rng, true, fittings)
    }
    return
  }
  if (ground && column === 0 && layout !== 'civic') {
    ctx.fillStyle = '#413a3aaf'
    ctx.fillRect(64, 58, 128, 191)
    ctx.fillStyle = gradient(ctx, 66, 63, 190, 235, '#474948', '#282b2d')
    ctx.fillRect(73, 67, 110, 179)
    if (fittings) {
      ctx.globalAlpha = .79
      sample(ctx, fittings, 0, 1, 73, 67, 110, 179)
      ctx.globalAlpha = 1
    }
    ctx.fillStyle = '#a59d9153'
    ctx.fillRect(126, 68, 2, 176)
    ctx.fillStyle = '#a29a89'
    ctx.fillRect(118, 151, 4, 15)
    ctx.fillStyle = '#b8b0a1'
    ctx.fillRect(58, 243, 139, 5)
    return
  }
  const window = upperWindow(layout)
  if (window) {
    const { width, y, height } = window
    windowPane(ctx, (256 - width) / 2, ground && !ship ? 78 : y, width, height, finish.trim, rng, false, fittings)
  }
}

// Preserve the photographed curtains and dark mullions inside each lit bay.
// vMapUv includes the atlas repeat, so the hash stays fixed as the camera moves.
function apartmentLights(material: T.MeshStandardMaterial, layout: Layout, intensity: {value:number}) {
  const opening = upperWindow(layout)
  if (!opening) return
  const {width, y, height} = opening
  material.customProgramCacheKey = () => 'windows-' + layout
  material.onBeforeCompile = shader => {
    shader.uniforms.lightsOn = intensity
    shader.uniforms.pane = { value: new T.Vector3((width-12)/512, 1-(y+height-5)/256, 1-(y+5)/256) }
    shader.fragmentShader = 'uniform float lightsOn; uniform vec3 pane;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        vec2 bay = vMapUv * 4.;
        vec2 local = fract(bay);
        if (lightsOn > 0. && bay.y > 4. && abs(local.x-.5) < pane.x && local.y>pane.y && local.y<pane.z) {
          vec3 seed = fract(floor(bay).xyx * vec3(.1031,.103,.0973));
          seed += dot(seed, seed.yzx + 33.33);
          float lamp = fract((seed.x + seed.y) * seed.z);
          if (lamp > .74) {
            vec3 tint = mix(vec3(1.,.78,.52),vec3(1.,.38,.092),fract(lamp*21.));
            float shade = 1.-smoothstep(.085,.27,sampledDiffuseColor.g);
            totalEmissiveRadiance += lightsOn * (.19 + .81*fract(lamp*43.))
              * tint * shade * (.64 + local.y*.62);
          }
        }
      `)
  }
}

export function facadeMaterials(lights: {value:number}) {
  const source = Promise.all([loadSurface(masonryUrl), loadSurface(fittingsUrl)])
  const balconyMap = canvasTexture(256, 256, ctx => {
    ctx.fillStyle = '#8b8783'
    ctx.fillRect(0, 0, 256, 256)
  })
  source.then(([, fittings]) => {
    if (!fittings) return
    const ctx = (balconyMap.image as HTMLCanvasElement).getContext('2d')!
    sample(ctx, fittings, 1, 1, 0, 0, 256, 256)
    balconyMap.needsUpdate = true
  })
  const balconySurfaces = palettes.map(([, accent]) => new T.MeshStandardMaterial({
    color: new T.Color(accent).lerp(new T.Color('#ffffff'), .35), map: balconyMap, roughness: .88,
  }))
  const cache = new Map<string, T.MeshStandardMaterial>()
  const groundCache = new Map<string, T.MeshStandardMaterial>()

  function finishFacade(building: Building, layout: Layout, seed: number) {
    const finish = finishes[layout]
    const colorVariant = layout === 'metro' || layout === 'ship' || layout === 'plain' ? 0 : (seed >>> 9) % 3
    const key = layout + colorVariant
    let material = cache.get(key)
    if (!material) {
      function draw(ctx: CanvasRenderingContext2D, masonry?: HTMLImageElement, fittings?: HTMLImageElement) {
        for (let row = 0; row < tiles; row++) {
          for (let column = 0; column < tiles; column++) {
            ctx.save()
            ctx.translate(column * tileSize, row * tileSize)
            paintBay(ctx, layout, finish, row, column, colorVariant, masonry, fittings)
            ctx.restore()
          }
        }
      }
      const map = canvasTexture(atlasSize, atlasSize, draw)
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.repeat.set(1 / tiles, 1 / tiles)
      source.then(([masonry, fittings]) => {
        if (!masonry && !fittings) return
        draw((map.image as HTMLCanvasElement).getContext('2d')!, masonry, fittings)
        map.needsUpdate = true
      })
      material = new T.MeshStandardMaterial({ map, roughness: .91, side: T.DoubleSide, vertexColors: true })
      apartmentLights(material, layout, lights)
      material.name = 'Residential facade atlas ' + key
      cache.set(key, material)
    }
    const palette = ((seed >>> 19) + (seed >>> 9)) % palettes.length
    const [field, ink, base, inset] = palettes[palette].map(color => new T.Color(color))
    field.multiplyScalar(.86 + ((seed >>> 13) % 23) / 100)
    if (building.colour && /^#[0-9a-f]{6}$/i.test(building.colour)) field.lerp(new T.Color(building.colour), .19)
    const pattern = (seed >>> 6) % 6
    const rhythm = 2 + ((seed >>> 23) % 4)
    const offset = (seed >>> 10) % 7
    function tint(level: number, levels: number, unit: number, side: number) {
      if (level === 0) return base
      const panel = Math.floor(unit / rhythm)
      const band = (level + offset) % rhythm
      if (level === levels - 1 && pattern < 3) return inset
      if (pattern === 0 && (panel + side + offset) % 4 === 1) return ink
      if (pattern === 1 && band === 0) return ink
      if (pattern === 2 && level < 3) return ink
      if (pattern === 3 && (panel + level + offset) % 5 <= 1) return inset
      if (pattern === 4 && (panel + side + offset) % 3 === 0) return inset
      if (pattern === 5 && band === 1 && (panel + offset) % 3 !== 2) return ink
      return field
    }
    return { material, tint, bay: finish.bay * (.92 + ((seed >>> 15) % 16) / 100), pattern,
      balcony: balconySurfaces[palette],
      paintedBay() {
        let panel = groundCache.get(key)
        if (panel) return panel
        const draw = (ctx: CanvasRenderingContext2D, masonry?: HTMLImageElement) =>
          paintBay(ctx, layout, finish, 0, 3, colorVariant, masonry, undefined, true)
        const map = canvasTexture(tileSize, tileSize, draw)
        map.wrapS = T.RepeatWrapping
        source.then(([masonry]) => {
          if (!masonry) return
          draw((map.image as HTMLCanvasElement).getContext('2d')!, masonry)
          map.needsUpdate = true
        })
        panel = new T.MeshStandardMaterial({ map, roughness: .93, side: T.DoubleSide, vertexColors: true })
        groundCache.set(key, panel)
        return panel
      },
    }
  }
  return { finishFacade }
}
