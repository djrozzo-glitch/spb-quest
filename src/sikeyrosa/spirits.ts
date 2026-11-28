/// <reference types="vite/client" />
import * as T from 'three'
import { canvasTexture } from '../facade'
import { straySpirits, tales, type Creature } from './folklore'
import figuresUrl from './assets/ozero-spirits.webp?inline'

const types: readonly Creature[] = ['domovoi', 'leshy', 'waterman', 'conductor']
const shade = { domovoi: '#ede3d8', leshy: '#d1ded9', waterman: '#a6c7be', conductor: '#c9dbeb' }
const soft = (value: number, from: number, to: number) => T.MathUtils.smoothstep(value, from, to)

export function buildSpirits(scene: T.Scene) {
  const maps = new Map(types.map(kind => [kind, canvasTexture(512, 512, () => {})]))
  const image = new Image()
  image.onload = () => {
    const half = image.width / 2
    types.forEach((kind, index) => {
      const map = maps.get(kind)!
      const ctx = (map.image as HTMLCanvasElement).getContext('2d')!
      ctx.drawImage(image, half * (index % 2) + 2, half * Math.floor(index / 2) + 2,
        half - 4, half - 4, 0, 0, 512, 512)
      map.needsUpdate = true
    })
  }
  image.src = figuresUrl

  const shadowMap = canvasTexture(96, 96, ctx => {
    const gradient = ctx.createRadialGradient(48, 48, 1, 48, 48, 47)
    gradient.addColorStop(0, '#101821b0')
    gradient.addColorStop(.46, '#11192260')
    gradient.addColorStop(1, '#12192200')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 96, 96)
  })
  const shadowGeometry = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const ringGeometry = new T.RingGeometry(.958, 1, 44).rotateX(-Math.PI / 2)
  const figures = [...tales.map(tale => tale.figure), ...straySpirits].map((entry, index) => {
    const sprite = new T.Sprite(new T.SpriteMaterial({
      map: maps.get(entry.kind), color: shade[entry.kind], transparent: true,
      depthWrite: false, alphaTest: .085, toneMapped: false, fog: true,
    }))
    sprite.center.set(.5, .04)
    const water = entry.kind === 'waterman'
    const ground = new T.Mesh(water ? ringGeometry : shadowGeometry, new T.MeshBasicMaterial({
      map: water ? null : shadowMap, color: water ? '#a5c4c4' : '#ffffff', depthWrite: false,
      transparent: true, toneMapped: false, fog: true,
    }))
    scene.add(sprite, ground)
    const anchor = index < tales.length
    return { entry, sprite, ground, phase: index * 2.399, anchor }
  })
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

  return (player: { x: number; z: number }, seconds: number, active = true) => {
    for (const { entry, sprite, ground, phase, anchor } of figures) {
      const time = reducedMotion ? phase : seconds + phase
      const [x, z] = entry.at
      const distance = Math.hypot(player.x - x, player.z - z)
      const water = entry.kind === 'waterman'
      const ghost = entry.kind === 'conductor'
      const pulsing = anchor ? .9 + Math.sin(time * .71) * .10 : soft(Math.sin(time * .37) + .31, -.36, .95)
      const fadeIn = anchor ? .64 + soft(distance, 1.7, 3.5) * .36 : soft(distance, 2.8, 6.5)
      const opacity = (1 - soft(distance, 34, 78)) * fadeIn * pulsing * (ghost ? .73 : .98)
      sprite.visible = ground.visible = active && opacity > .035
      if (!sprite.visible) continue
      const drift = entry.drift ?? .13
      const dx = Math.sin(time * (ghost ? .36 : .58)) * drift
      const dz = Math.cos(time * .42) * drift * .47
      const breathe = Math.sin(time * .94) * .017
      const bottom = water ? -.47 : ghost ? .045 : .01
      sprite.position.set(x + dx, bottom + Math.abs(breathe), z + dz)
      sprite.scale.set(entry.height * (1 - breathe), entry.height * (1 + breathe), 1)
      sprite.material.opacity = opacity
      ground.position.set(x + dx, water ? .019 : .092, z + dz)
      const size = water ? 1.0 + (Math.sin(time * 1.12) + 1) * .70 : entry.height * .58
      ground.scale.set(size, 1, size * (water ? 1 : .78))
      ground.material.opacity = opacity * (water ? .24 : .52)
    }
  }
}
