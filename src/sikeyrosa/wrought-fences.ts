import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { barriers } from './street-collision'

const material = (color: string) => new T.MeshStandardMaterial({ color, roughness: .88, metalness: .16 })
const bar = new T.BoxGeometry(1,1,1)
type Instance = (material: T.Material, geometry: T.BufferGeometry, x: number, y: number, z: number,
  sx: number, sy: number, sz: number, yaw?: number) => void

function panel(style: 'low' | 'cross' | 'ornate') {
  const parts: T.BufferGeometry[] = []
  function rod(x: number, y: number, nx: number, ny: number, thickness: number) {
    parts.push(bar.clone().scale(Math.hypot(nx-x,ny-y), thickness, .055)
      .rotateZ(Math.atan2(ny-y,nx-x)).translate((x+nx)/2,(y+ny)/2,0))
  }
  rod(-.49,.18,.49,.18,.033)
  rod(-.49,.87,.49,.87,.038)
  if (style === 'low') {
    rod(-.47,.15,-.47,.86,.036)
    rod(.47,.15,.47,.86,.036)
    rod(-.47,.19,0,.85,.032)
    rod(0,.85,.47,.19,.032)
    rod(-.47,.85,0,.19,.032)
    rod(0,.19,.47,.85,.032)
  } else if (style === 'cross') {
    rod(-.46,.21,.46,.85,.025)
    rod(-.46,.85,.46,.21,.025)
    rod(0,.18,0,.95,.027)
    for (const x of [-.40,.40]) rod(x,.18,x,.88,.025)
  } else {
    for (const x of [-.43,-.29,-.15,0,.15,.29,.43]) rod(x,.14,x,.96,.021)
    for (const x of [-.29,0,.29]) {
      rod(x-.12,.53,x,.73,.021); rod(x,.73,x+.12,.53,.021)
      rod(x+.12,.53,x,.33,.021); rod(x,.33,x-.12,.53,.021)
      const finial = new T.ConeGeometry(.029,.075,4,1).translate(x,.965,0)
      parts.push(finial)
    }
  }
  const geometry = mergeGeometries(parts)
  parts.forEach(item => item.dispose())
  return geometry!
}

export function drawFences(instance: Instance, wall: T.Material, hedge: T.Material) {
  const templates = { low: panel('low'), cross: panel('cross'), ornate: panel('ornate') }
  const paint = { low: material('#484b35'), cross: material('#434740'), ornate: material('#404744') }
  const placedPosts = new Set<string>()
  for (const {a,b,kind,height,thickness} of barriers) {
    const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz)
    const yaw=Math.atan2(-dz,dx), x=(a[0]+b[0])/2, z=(a[1]+b[1])/2
    if (kind === 'wall' || kind === 'hedge') {
      instance(kind === 'wall' ? wall : hedge, bar, x, height/2, z, length, height, thickness, yaw)
      if (kind === 'wall') instance(wall, bar, x, height-.035, z, length+.015,.07,thickness+.045,yaw)
      continue
    }
    const finish = paint[kind]
    const divisions = Math.max(1, Math.round(length/(kind==='low'?1.52:2.22)))
    for (let i=0;i<divisions;i++) {
      const t=(i+.5)/divisions
      instance(finish,templates[kind],a[0]+dx*t,0,a[1]+dz*t,length/divisions,height,1,yaw)
    }
    for (let i=0;i<=divisions;i++) {
      const px=a[0]+dx*i/divisions, pz=a[1]+dz*i/divisions
      const key=Math.round(px*20)+':'+Math.round(pz*20)+':'+Math.round(height*20)
      if (placedPosts.has(key)) continue
      placedPosts.add(key)
      instance(finish,bar,px,height/2,pz,thickness*.80,height,thickness*.80,yaw)
      instance(finish,bar,px,height-.017,pz,thickness,.034,thickness,yaw)
    }
  }
}
