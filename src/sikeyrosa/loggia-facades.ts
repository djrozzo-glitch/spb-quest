import * as T from 'three'
import { canvasTexture, randomSeed } from '../facade'
import type { Point } from './district'

const models = new Map([
  ['way/23268793', { signed: '17 к2', plinth: '#ba8173', upper: '#d3cba4', roof: '#446761' }],
  ['way/23156958', { signed: '15 к1', plinth: '#bd9080', upper: '#d7ceb1', roof: '#4b6261' }],
  ['way/23268767', { signed: '21 к1', plinth: '#bb8d7f', upper: '#d8d1b3', roof: '#576c61' }],
])

type Box = (material: T.Material, x: number, y: number, z: number, width: number, height: number,
  depth: number, yaw?: number) => void

export function loggiaFacades(box: Box) {
  function mosaic(color: string) {
    const map = canvasTexture(128, 128, ctx => {
      const grit = randomSeed(61277)
      ctx.fillStyle = '#d7d2c3'
      ctx.fillRect(0, 0, 128, 128)
      for (let z=0;z<16;z++) for (let x=0;x<16;x++) {
        const shade = Math.floor(181 + grit()*39)
        ctx.fillStyle = 'rgb('+shade+','+(shade-5)+','+(shade-9)+')'
        ctx.fillRect(x*8, z*8, 7.3, 7.3)
      }
    })
    return new T.MeshStandardMaterial({ color, map, roughness: .92 })
  }
  const finishes = new Map([...models].map(([id, model]) => [id, {
    upper: mosaic(model.upper), lower: mosaic(model.plinth),
    roof: new T.MeshStandardMaterial({ color: model.roof, roughness: .86 }),
  }]))
  const plaster = mosaic('#f1ece2')
  const solid = (color: string) => new T.MeshStandardMaterial({ color, roughness:.88 })
  const frame = solid('#d3d5ca'), concrete = solid('#8d8e94'), shadow = solid('#3c4246')
  const iron = solid('#77746a'), door = solid('#795754'), eaves = solid('#805856')
  const panes = ['#68797e','#505d61','#89908b','#8b8b7c','#6d6963','#404d54','#999b92'].map(solid)
  const plaques = new Map([...models].map(([id,model]) => [id, new T.MeshBasicMaterial({
    map: canvasTexture(160,84,ctx => {
      ctx.fillStyle='#25475a'; ctx.fillRect(0,0,160,84)
      ctx.fillStyle='#f1e8d6'; ctx.font='bold 43px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'
      ctx.fillText(model.signed,80,43,146)
      ctx.strokeStyle='#e3ddc8'; ctx.strokeRect(4,4,152,76)
    }), toneMapped:false,
  })]))

  return function facade(id: string, a: Point, b: Point, nx: number, nz: number, levels: number, height: number, seed: number) {
    const paint = finishes.get(id)
    const length = Math.hypot(b[0]-a[0], b[1]-a[1])
    if (!paint || length < 10 || nz > -.60) return false
    const tx=(b[0]-a[0])/length, tz=(b[1]-a[1])/length, yaw=Math.atan2(-tz,tx)
    const bottom = .06, floor = (height-bottom) / levels
    const sections = Math.max(1,Math.round(length / 23.8))
    const segment = length/sections
    const paintable: {left:number;right:number;low:number;high:number;depth:number}[] = []
    function band(material: T.Material, u: number, y: number, width: number, thick: number, depth: number, offset = 0) {
      box(material,a[0]+tx*u+nx*offset,y,a[1]+tz*u+nz*offset,width,thick,depth,yaw)
    }
    function window(u: number, y: number, width: number, h: number, offset: number, number: number, dividers: number) {
      band(frame,u,y,width+.071,h+.083,.055,offset)
      const pane = width / dividers
      for (let i=0;i<dividers;i++) band(panes[(number+i*3)%panes.length],u+(i-(dividers-1)/2)*pane,y,pane-.043,h,.026,offset+.038)
      band(concrete,u,y-h*.51,width+.13,.049,.12,offset+.046)
    }
    band(shadow,length/2,height/2,length+.018,height-.02,.055,-.095)
    band(concrete,length/2,.27,length,.45,.095,.082)
    for (let j=0;j<sections;j++) {
      const u=j*segment
      const towerWidth=segment*(id==='way/23268793'?.34:.32)
      const galleries=segment-towerWidth
      const risalit=u+towerWidth/2, ribbon=u+towerWidth+galleries/2
      const bays=Math.max(2,Math.round(galleries/3.36))
      const glazed= galleries/bays
      if (towerWidth>4.5) paintable.push({left:u+.1,right:risalit-.85,low:.58,high:2.26,depth:.12})
      const pier = u+towerWidth+Math.floor(bays*.45)*glazed
      paintable.push({left:pier+.18,right:pier+glazed-.12,low:.25,high:1.04,depth:.345})
      band(paint.upper,risalit,height-.11,towerWidth,.85,.155,.05)
      band(paint.roof,ribbon,height-.34,galleries,.32,.44,.28)
      band(concrete,risalit,height+.29,towerWidth+.12,.12,.43,.075)
      for (let story=0;story<levels;story++) {
        const base=bottom+story*floor
        const rise=base+floor*.55
        const wall=story<3?paint.lower:paint.upper
        band(wall,risalit,rise,towerWidth,floor*.995,.15,.035)
        band(iron,risalit,base+.07,towerWidth,.022,.035,.126)
        if (story===0) {
          band(door, risalit,base+1.23,1.30,2.25,.09,.133)
          band(eaves,risalit,base+2.42,1.86,.13,.55,.323)
          band(plaques.get(id)!,risalit+towerWidth*.285,base+2.22,.58,.25,.038,.135)
        } else {
          const columns=towerWidth>5.6?3:2
          for (let i=0;i<columns;i++) {
            window(u+towerWidth*(i+.54)/columns,base+1.69,Math.min(1.04,towerWidth*.188),1.16,.135,seed+story*7+j*3+i*131,2)
          }
        }
        const lower = story===0 ? .92 : .90
        band(plaster,ribbon,base+lower*.63,galleries,lower,.23,.22)
        band(concrete,ribbon,base+lower+1.43,galleries,.16,.29,.26)
        for (let k=0;k<bays;k++) {
          const bx=u+towerWidth+(k+.5)*glazed
          band(plaster,bx-glazed*.48,base+1.41,.10,1.52,.38,.20)
          const isOpen = (seed+j*13+story*17+k*19)%12===0
          if (!isOpen) window(bx,base+1.70,glazed*.92,1.25,(k+story)%5===0?.080:.204,seed+j*17+story*31+k*11,glazed>3.1?4:3)
          else band(shadow,bx,base+1.58,glazed*.90,1.25,.045,.009)
        }
        band(wall,ribbon,base+(floor+2.42)/2,galleries,Math.max(.09,floor-2.42),.11,.079)
      }
    }
    return paintable
  }
}
