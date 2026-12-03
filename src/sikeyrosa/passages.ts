import * as T from 'three'
import { canvasTexture, randomSeed } from '../facade'
import { district, type Point } from './district'
import type { wallArt } from './wall-art'
import type { Blocked } from './street-collision'

type Passage = {
  way: string; near: Point; span: readonly [number, number]; depth: number; style: number; sign: string
}

// The spans meet the original building faces. The axes come from the mapped walkways and service lanes.
export const passageSites: readonly Passage[] = [
  { way: 'way/231966854', near: [-8.295, -255.429], span: [-4.56, 11.24], depth: 3.6, style: 2, sign: 'СЕВЕРНЫЙ КОНТУР' },
  { way: 'way/176259335', near: [545.662, -251.503], span: [-4.22, 4.35], depth: 3.6, style: 0, sign: 'ДВОР 03' },
  { way: 'way/145466572', near: [540.813, -133.207], span: [-6.58, 7.25], depth: 3.0, style: 1, sign: 'ПРОХОД 04' },
  { way: 'way/133518627', near: [833.099, -32.728], span: [-9.39, 8.19], depth: 4.2, style: 2, sign: 'ГАЛЕРЕЯ' },
  { way: 'way/172522364', near: [1168.12, -80.708], span: [-8.62, 10.74], depth: 3.3, style: 1, sign: 'ЛИНИЯ 6' },
  { way: 'way/96290905', near: [1295.715, -214.196], span: [-7.51, 6.06], depth: 4.1, style: 0, sign: 'ВОСТОЧНЫЙ ДВОР' },
]

function pathFrame(site: Passage) {
  const way = district.lines.find(line => line.id === site.way)
  if (!way) return
  const [ox, oz] = site.near
  let best = .18
  let frame: { x: number; z: number; tx: number; tz: number } | undefined
  for (let i = 1; i < way.points.length; i++) {
    const [ax, az] = way.points[i - 1], [bx, bz] = way.points[i]
    const len = Math.hypot(bx - ax, bz - az)
    if (len < site.depth + 1) continue
    const tx = (bx - ax) / len, tz = (bz - az) / len
    const along = (ox - ax) * tx + (oz - az) * tz
    if (along < site.depth / 2 || along > len - site.depth / 2) continue
    const x = ax + tx * along, z = az + tz * along
    const distance = Math.hypot(ox - x, oz - z)
    if (distance < best) {
      best = distance
      frame = { x, z, tx, tz }
    }
  }
  return frame
}

function portalMaterial(base: string, mortar: string, type: number) {
  const map = canvasTexture(192, 128, ctx => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 192, 128)
    const rng = randomSeed(92573 + type * 3701)
    for (let i = 0; i < 1550; i++) {
      ctx.fillStyle = rng() > .5 ? '#24181725' : '#f7e6bc24'
      ctx.fillRect(rng() * 192, rng() * 128, .6 + rng() * 3.2, .4 + rng() * 1.7)
    }
    const rowHeight = type === 0 ? 16 : 64
    const width = type === 0 ? 48 : 96
    ctx.fillStyle = mortar
    for (let row = 0; row * rowHeight < 128; row++) {
      const rowY = row * rowHeight
      ctx.fillRect(0, rowY, 192, type === 0 ? 1.5 : 2)
      for (let u = (row % 2) * width / 2; u < 192; u += width) ctx.fillRect(u, rowY, 1.4, rowHeight)
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return new T.MeshStandardMaterial({ map, color: '#e5ddd3', roughness: .93, side: T.DoubleSide })
}

export function addPassages(scene: T.Scene, blocked: Blocked, art: ReturnType<typeof wallArt>) {
  const surfaces = [
    portalMaterial('#925e4d', '#a28f79', 0),
    portalMaterial('#849c93', '#60706b', 1),
    portalMaterial('#bc9b7a', '#8e725b', 2),
  ]
  const trim = ['#b98864', '#b9c9b9', '#dcc197'].map(color => new T.MeshStandardMaterial({ color, roughness: .87, side: T.DoubleSide }))
  const bottom = new T.MeshStandardMaterial({ color: '#645c51', roughness: .94, side: T.DoubleSide })
  const beam = new T.MeshStandardMaterial({ color: '#393d3b', roughness: .88 })
  const enamel = new T.MeshBasicMaterial({ color: '#ffe2ac' })
  const shadow = new T.MeshBasicMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    map: canvasTexture(128, 128, ctx => {
      const gradient = ctx.createRadialGradient(64, 64, 14, 64, 64, 64)
      gradient.addColorStop(0, '#151c2290')
      gradient.addColorStop(.63, '#151c2240')
      gradient.addColorStop(1, '#151c2200')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 128, 128)
    }), toneMapped: false,
  })
  const plaqueGeometry = new T.PlaneGeometry(1, 1)
  const box = new T.BoxGeometry(1, 1, 1)
  for (const [index, site] of passageSites.entries()) {
    const frame = pathFrame(site)
    if (!frame) continue
    const { x, z, tx, tz } = frame
    const open = [-site.depth / 2 - .7, -1, 0, 1, site.depth / 2 + .7]
      .every(along => [-.56, 0, .56].every(across => !blocked(x + tx * along - tz * across, z + tz * along + tx * across, 0, .34)))
    if (!open) continue
    const [left, right] = [site.span[0] - .68, site.span[1] + .68]
    const { depth, style } = site
    const spring = style === 1 ? 4.78 : 4.18
    const rise = [2.28, 1.12, 2.02][style]
    const cap = spring + rise + 1.04
    const opening = (u: number) => spring + rise * (1 - (u / (u < 0 ? -left : right)) ** 2) ** (style === 1 ? 1.2 : .66)
    const steps = 30
    const positions = Array.from({ length: steps + 1 }, (_, index) => T.MathUtils.lerp(left, right, index / steps))
    const entry = new T.Group()
    entry.name = 'Passage · ' + site.sign
    entry.position.set(x, 0, z)
    entry.rotation.y = Math.atan2(-tx, -tz)
    entry.userData = { way: site.way, axis: [tx, tz], depth }
    scene.add(entry)

    const outline = new T.Shape()
    outline.moveTo(left, cap)
    for (const u of positions) outline.lineTo(u, opening(u))
    outline.lineTo(right, cap)
    outline.closePath()
    const shell = new T.ExtrudeGeometry(outline, { depth, bevelEnabled: false, curveSegments: 1 })
    const uv = shell.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.4, uv.getY(i) / 1.62)
    const arch = new T.Mesh(shell, [surfaces[style], bottom])
    arch.position.z = -depth / 2
    entry.add(arch)
    const cast = new T.Mesh(new T.PlaneGeometry(right - left, depth * 2.55).rotateX(-Math.PI / 2), shadow)
    cast.position.set((right + left) / 2, .072, 0)
    entry.add(cast)

    function piece(material: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
      const mesh = new T.Mesh(box, material)
      mesh.position.set(x, y, z)
      mesh.scale.set(w, h, d)
      entry.add(mesh)
      return mesh
    }
    piece(trim[style], (right + left) / 2, cap, 0, right - left, .22, depth + .32)
    piece(beam, 0, spring + rise - .12, 0, .86, .24, .33)
    piece(enamel, 0, spring + rise - .26, 0, .51, .05, .18)
    const signMap = canvasTexture(512, 96, ctx => {
      ctx.fillStyle = ['#314750', '#34493e', '#5b3e39'][style]
      ctx.fillRect(0, 0, 512, 96)
      ctx.strokeStyle = '#d7c5a5'
      ctx.strokeRect(5, 5, 502, 86)
      ctx.font = 'bold 47px sans-serif'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#e9dfc6'
      ctx.fillText(site.sign, 256, 49, 470)
    })
    const sign = new T.MeshStandardMaterial({ map: signMap, roughness: .83 })
    const moulding = new T.InstancedMesh(box, trim[style], positions.length * 2 - 2)
    const strip = new T.Object3D()
    let segments = 0
    for (const direction of [-1, 1]) {
      const side = direction * (depth / 2 + .034)
      for (let i = 1; i < positions.length; i++) {
        const a = positions[i - 1], b = positions[i]
        const ya = opening(a), yb = opening(b)
        strip.position.set((a + b) / 2, (ya + yb) / 2 + .13, side)
        strip.scale.set(Math.hypot(b - a, yb - ya) + .019, .19, .13)
        strip.rotation.z = Math.atan2(yb - ya, b - a)
        strip.updateMatrix()
        moulding.setMatrixAt(segments++, strip.matrix)
      }
      const tag = direction === 1 ? art.logo(index*5+2) : art.lyrics(index*3+9)
      const face = plaqueGeometry.clone()
      const decalUV = face.getAttribute('uv')
      for (let k=0;k<decalUV.count;k++) decalUV.setXY(k,tag.u+tag.w*decalUV.getX(k),tag.v+tag.h*decalUV.getY(k))
      const graffiti = new T.Mesh(face,tag.material)
      graffiti.scale.set(Math.min(3.2,(right-left)*.31),.71,1)
      graffiti.position.set((right-left)*.27,cap-.48,side)
      graffiti.rotation.y = direction === -1 ? Math.PI : 0
      entry.add(graffiti)
      const badge = new T.Mesh(plaqueGeometry, sign)
      badge.scale.set(2.42, .454, 1)
      badge.position.set(0, cap - .51, side + direction * .077)
      badge.rotation.y = direction === -1 ? Math.PI : 0
      entry.add(badge)
    }
    moulding.computeBoundingSphere()
    entry.add(moulding)
  }
}
