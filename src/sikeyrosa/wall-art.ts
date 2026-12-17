/// <reference types="vite/client" />
import * as T from 'three'
import atlas from './assets/spray.webp?inline'
import { paintRun } from './rave-art'

export function wallArt() {
  const map = new T.TextureLoader().load(atlas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const material = new T.MeshStandardMaterial({
    map, roughness: .98, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1,
    emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .065,
  })
  material.name = 'Rave flyer wordmarks'
  return { material, run: paintRun }
}
