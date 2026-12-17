import { buildingPassages, district, extent, stages, type Point } from './district'
import { cornerWalkways } from './building-passages'
import type { YardFind } from './yard-props'
import { zebraMarkings } from './street-layout'
import { barriers } from './street-collision'
import { skateSpots, southYard, streetBanks } from './skate'
import { carShapes, parkedCars } from './vehicles'

export type Pose = { x: number; z: number; yaw: number }
type MapMode = 'overview' | 'mini' | 'street'
type FindMarkers = { finds: readonly YardFind[]; found: ReadonlySet<string> }
const [left, north, right, south] = district.bounds
const spanX = right - left
const spanZ = south - north

function area(ctx: CanvasRenderingContext2D, rings: Point[][]) {
  ctx.beginPath()
  for (const ring of rings) {
    const [first, ...rest] = ring
    ctx.moveTo(...first)
    for (const point of rest) ctx.lineTo(...point)
    ctx.closePath()
  }
  ctx.fill('evenodd')
}

function path(ctx: CanvasRenderingContext2D, points: Point[]) {
  const [first, ...rest] = points
  ctx.beginPath()
  ctx.moveTo(...first)
  for (const point of rest) ctx.lineTo(...point)
  ctx.stroke()
}

function makeAtlas() {
  const atlas = document.createElement('canvas')
  atlas.width = Math.ceil(spanX * 1.25)
  atlas.height = Math.ceil(spanZ * 1.25)
  const ctx = atlas.getContext('2d')!
  ctx.fillStyle = '#253539'
  ctx.fillRect(0, 0, atlas.width, atlas.height)
  ctx.scale(atlas.width / spanX, atlas.height / spanZ)
  ctx.translate(-left, -north)
  const areaColor: Record<string, string> = {
    grass: '#3b5149', wood: '#34524c', park: '#3b5149', water: '#35586b',
    playground: '#64584d', fitness_station: '#64584d', pitch: '#496455',
    track: '#62564b', parking: '#384346', plaza: '#505955',
  }
  for (const feature of district.areas) {
    ctx.fillStyle = areaColor[feature.kind] ?? '#3c4a45'
    area(ctx, feature.rings)
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const line of district.lines) {
    if (line.kind === 'road') {
      ctx.strokeStyle = line.name === 'улица Сикейроса' ? '#c5ac76' : '#788985'
      ctx.lineWidth = (line.width ?? 4.2) + 1.1
    } else if (line.kind === 'tram') {
      ctx.strokeStyle = '#93817d'
      ctx.lineWidth = 1.35
    } else if (line.kind === 'fence' || line.kind === 'wall' || line.kind === 'retaining_wall') {
      continue
    } else {
      ctx.strokeStyle = line.kind === 'tree_row' || line.kind === 'hedge' ? '#547061' : '#637370'
      ctx.lineWidth = line.kind === 'crossing' ? 2.1 : 1.15
    }
    path(ctx, line.points)
  }
  ctx.strokeStyle = '#b7b7a0'
  ctx.lineWidth = .85
  for (const { stripes } of zebraMarkings) for (const { at: [x,z], yaw } of stripes) {
    const w = Math.sin(yaw) * 1.48, d = Math.cos(yaw) * 1.48
    path(ctx, [[x - w, z - d], [x + w, z + d]])
  }
  ctx.strokeStyle = '#68746a'
  ctx.lineWidth = .82
  for (const { a, b } of barriers) path(ctx, [a, b])
  for (const building of district.buildings) {
    ctx.fillStyle = building.kind === 'train_station' ? '#ad8b5b' : '#536461'
    area(ctx, building.rings)
    ctx.strokeStyle = '#677873'
    ctx.lineWidth = .85
    ctx.stroke()
  }
  ctx.strokeStyle='#b1ada0'
  ctx.lineWidth=2.1
  for (const route of cornerWalkways) path(ctx,route)
  for (const passages of buildingPassages.values()) {
    for (const p of passages) {
      ctx.lineWidth=p.drive ? p.width-.45 : 2.1
      ctx.strokeStyle=p.drive ? '#e5c694' : '#b1ada0'
      path(ctx,p.access??[p.from,p.to])
    }
  }
  for (const car of parkedCars) {
    const { profile, width } = carShapes[car.type]
    ctx.save()
    ctx.translate(car.x, car.z)
    ctx.rotate(-car.yaw)
    ctx.fillStyle = car.color
    ctx.fillRect(profile[0][0], -width * .5, profile[profile.length - 1][0] - profile[0][0], width)
    ctx.restore()
  }
  for (const item of district.points) {
    if (item.kind !== 'stop' && item.kind !== 'metro') continue
    ctx.fillStyle = item.kind === 'metro' ? '#91bece' : '#a39b7f'
    ctx.fillRect(item.at[0] - 1.2, item.at[1] - 1.2, 2.4, 2.4)
  }
  ctx.fillStyle = '#d1dad1'
  ctx.font = '700 21px Arial'
  for (const water of district.areas.filter(feature => feature.kind === 'water' && feature.name)) {
    const [x0, z0, x1, z1] = extent(water.rings[0])
    ctx.fillText(water.name!, Math.max(left, x0) + 18, (Math.max(north, z0) + Math.min(south, z1)) / 2, Math.min(right, x1) - Math.max(left, x0) - 35)
  }
  ctx.fillText('СИКЕЙРОСА', 531, -5)
  ctx.font = '17px Arial'
  ctx.fillText('пр. Энгельса', 83, -395)
  ctx.fillText('ул. Есенина', 463, 103)
  ctx.fillText('пр. Художников', 1164, -208)
  return atlas
}

export function districtMap() {
  const atlas = makeAtlas()
  return function draw(canvas: HTMLCanvasElement, player: Pose, active: number, mode: MapMode, skating = false, album?: FindMarkers) {
    const width = canvas.clientWidth, height = canvas.clientHeight
    if (width === 0 || height === 0) return
    const dpi = Math.min(window.devicePixelRatio || 1, 1.7)
    const pixelWidth = Math.round(width * dpi), pixelHeight = Math.round(height * dpi)
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(dpi, 0, 0, dpi, 0, 0)
    ctx.fillStyle = '#172427'
    ctx.fillRect(0, 0, width, height)
    const overview = mode === 'overview'
    const zoom = overview ? Math.min((width - 12) / spanX, (height - 12) / spanZ)
      : mode === 'mini' ? Math.max(.46, width / 410) : Math.max(1.5, Math.min(4, width / 375))
    const cx = overview ? (left + right) / 2 : player.x
    const cz = overview ? (north + south) / 2 : player.z
    const sx = (x: number) => width / 2 + (x - cx) * zoom
    const sy = (z: number) => height / 2 + (z - cz) * zoom
    ctx.drawImage(atlas, sx(left), sy(north), spanX * zoom, spanZ * zoom)

    ctx.textAlign = 'left'
    if (skating) for (const spot of skateSpots) {
      const [l, n, r, s] = spot.area
      ctx.fillStyle = '#b6d27243'
      ctx.fillRect(sx(l), sy(n), (r - l) * zoom, (s - n) * zoom)
      if (mode === 'street') {
        ctx.fillStyle = '#d4b88e'
        for (const bank of spot.banks) {
          ctx.fillRect(sx(bank.x), sy(bank.z - bank.width / 2), bank.profile[bank.profile.length - 1][0] * zoom, bank.width * zoom)
        }
        ctx.fillStyle = '#c4d2c7'
        for (const rail of spot.rails) ctx.fillRect(sx(rail.x), sy(rail.z) - 1, rail.length * zoom, 2)
      } else {
        const [x, z] = spot.at
        ctx.fillStyle = '#d9ec88'
        ctx.fillRect(sx(x) - 4, sy(z) - 4, 8, 8)
        if (overview) {
          ctx.font = '600 12px Arial'
          ctx.textBaseline = 'middle'
          ctx.fillText(spot.name, sx(x) + 7, sy(z) - 10)
        }
      }
    }
    if (skating) {
      ctx.fillStyle = '#d4b88e'
      for (const bank of streetBanks) {
        const length = bank.profile[bank.profile.length - 1][0] * zoom
        ctx.fillRect(sx(bank.x), sy(bank.z - bank.width / 2), Math.max(3, length), Math.max(2, bank.width * zoom))
      }
      if (overview) {
        const x = sx(southYard.x), y = sy(southYard.z)
        ctx.fillStyle = '#d9ec88'
        ctx.fillRect(x - 4, y - 4, 8, 8)
        ctx.font = '600 12px Arial'
        ctx.textBaseline = 'middle'
        ctx.fillText(southYard.name, x + 8, y + 10)
      }
    }
    if (skating && album) for (const { id, at: [x,z] } of album.finds) {
      const px = sx(x), py = sy(z), size = overview ? 4.2 : 3.8
      const found = album.found.has(id)
      if (found && !overview) continue
      ctx.beginPath()
      ctx.moveTo(px, py - size); ctx.lineTo(px + size, py); ctx.lineTo(px, py + size); ctx.lineTo(px - size, py); ctx.closePath()
      ctx.fillStyle = found ? '#858584' : '#e1afe4'
      ctx.fill()
      ctx.strokeStyle = '#283439'; ctx.lineWidth = 1.1; ctx.stroke()
    }
    if (!skating) for (const [i, stage] of stages.entries()) {
      const x = sx(stage.at[0]), y = sy(stage.at[1])
      const current = active === i
      ctx.beginPath()
      ctx.arc(x, y, current ? 7 : 4.8, 0, Math.PI * 2)
      ctx.fillStyle = current ? '#ffc47a' : i < active ? '#a9c7aa' : '#b8bba9'
      ctx.fill()
      ctx.strokeStyle = '#263638'; ctx.lineWidth = 1.8; ctx.stroke()
      if (overview) {
        ctx.fillStyle = '#fbebce'
        ctx.font = '600 13px Arial'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(i + 1), x + 10, y - 9)
      }
    }

    ctx.save()
    ctx.translate(sx(player.x), sy(player.z))
    ctx.rotate(-player.yaw)
    ctx.beginPath()
    ctx.moveTo(0, -10); ctx.lineTo(6, 6); ctx.lineTo(0, 3.7); ctx.lineTo(-6, 6); ctx.closePath()
    ctx.fillStyle = skating ? '#e1f38b' : '#fff0c9'; ctx.fill()
    ctx.strokeStyle = '#20353b'; ctx.lineWidth = 2; ctx.stroke()
    ctx.restore()

    ctx.font = '700 13px Arial'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#eee0c5'
    ctx.fillText('С', width - 9, 8)
  }
}
