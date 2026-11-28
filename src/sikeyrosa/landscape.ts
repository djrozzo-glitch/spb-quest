/// <reference types="vite/client" />
import * as T from 'three'
import { canvasTexture } from '../facade'
import groundUrl from './assets/summer-ground.webp?inline'
import crownsUrl from './assets/summer-crowns.webp?inline'
import barkUrl from './assets/summer-bark.jpg?inline'

const side = 512

function load(url: string) {
  const image = new Image()
  return new Promise<HTMLImageElement | undefined>(resolve => {
    image.onload = () => resolve(image)
    image.onerror = () => resolve(undefined)
    image.src = url
  })
}

function atlasTexture(source: Promise<HTMLImageElement | undefined>,
  placeholder: string, draw: (ctx: CanvasRenderingContext2D, image: HTMLImageElement) => void) {
  const texture = canvasTexture(side, side, ctx => {
    if (placeholder) {
      ctx.fillStyle = placeholder
      ctx.fillRect(0, 0, side, side)
    }
  })
  source.then(image => {
    if (!image) return
    const ctx = (texture.image as HTMLCanvasElement).getContext('2d')!
    ctx.clearRect(0, 0, side, side)
    draw(ctx, image)
    texture.needsUpdate = true
  })
  return texture
}

export function terrainMaterials() {
  const source = load(groundUrl)
  const metres = new Map<T.Material, number>()

  function ground(column: number, row: number, fallback: string, color: string, period: number, paving = false) {
    const map = atlasTexture(source, fallback, (ctx, image) => {
      const span = image.width / 2
      const x = column * span
      const y = row * span
      if (paving) {
        // Sample two whole paving slabs across each tile to keep the joints continuous.
        ctx.drawImage(image, x + span * .002, y + span * .002, span * .668, span * .668, 0, 0, side, side)
        return
      }
      // Reflect every other sample so both axes meet without hard square edges.
      if (column === 0 && row === 0) ctx.filter = 'saturate(.69)'
      for (const dx of [0, 1]) for (const dy of [0, 1]) {
        ctx.save()
        ctx.translate(dx * side, dy * side)
        ctx.scale(dx ? -1 : 1, dy ? -1 : 1)
        ctx.drawImage(image, x + 8, y + 8, span - 16, span - 16, 0, 0, side / 2, side / 2)
        if (column === 0 && row === 0) {
          ctx.globalAlpha = .22
          ctx.drawImage(image, span + 8, 8, span - 16, span - 16, 0, 0, side / 2, side / 2)
        }
        ctx.restore()
      }
      ctx.filter = 'none'
    })
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 8
    const material = new T.MeshStandardMaterial({ color, map, roughness: .97, side: T.DoubleSide })
    metres.set(material, period)
    return material
  }

  return {
    metres,
    grass: ground(0, 0, '#668246', '#d7ddca', 3.5),
    park: ground(0, 0, '#6f8051', '#ccd4ad', 3.5),
    forestFloor: ground(1, 0, '#6c674f', '#bdc1a9', 4.1),
    earth: ground(1, 0, '#767361', '#dedacc', 4.7),
    road: ground(0, 1, '#66676a', '#c1c2c9', 6.1),
    sideRoad: ground(0, 1, '#747170', '#ded5c9', 6.1),
    path: ground(0, 1, '#777674', '#ece9de', 5.2),
    paving: ground(1, 1, '#a5a098', '#dfded5', .66, true),
  }
}

export function plantingMaterials() {
  const source = load(crownsUrl)
  const leaves = ['birch', 'linden', 'poplar', 'lilac'].map((name, index) => {
    const map = atlasTexture(source, '', (ctx, image) => {
      const span = image.width / 2
      ctx.drawImage(image, (index % 2) * span + 3, Math.floor(index / 2) * span + 3, span - 6, span - 6, 0, 0, side, side)
    })
    const material = new T.MeshBasicMaterial({
      map, color: ['#e0e1c3', '#e2e7cb', '#d8ddc8', '#d1dbc1'][index],
      side: T.DoubleSide, alphaTest: .39, alphaToCoverage: true, toneMapped: false,
    })
    material.name = name + ' foliage'
    return material
  })

  const barkSource = load(barkUrl)
  const bark = ['#b8b5a9', '#6f6153', '#625b50'].map((fallback, index) => {
    const map = atlasTexture(barkSource, fallback, (ctx, image) => {
      const span = image.width / 2
      const x = index % 2 * span + 5
      const y = Math.floor(index / 2) * span + 5
      ctx.drawImage(image, x, y, span - 10, span - 10, 0, 0, side, side)
    })
    map.wrapT = T.MirroredRepeatWrapping
    map.repeat.set(1, 3)
    return new T.MeshStandardMaterial({ map, color: index === 0 ? '#eeede4' : '#d0c9bd', roughness: .97 })
  })

  const shade = canvasTexture(128, 128, ctx => {
    const grad = ctx.createRadialGradient(64, 64, 3, 64, 64, 64)
    grad.addColorStop(0, '#232b1a8a')
    grad.addColorStop(.49, '#232b1a59')
    grad.addColorStop(.77, '#232b1a24')
    grad.addColorStop(1, '#232b1a00')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 128, 128)
  })
  const shadow = new T.MeshBasicMaterial({
    map: shade, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  })
  const blade = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide })
  return { leaves, bark, shadow, blade }
}
