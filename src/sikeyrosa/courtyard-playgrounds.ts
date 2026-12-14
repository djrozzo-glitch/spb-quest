import * as T from 'three'
import { canvasTexture, randomSeed } from '../facade'
import { district, extent, inArea, type Point } from './district'
import type { createStreetCollision } from './street-collision'
import { pathClearance, roadClearance } from './street-layout'

type Place = (material: T.Material, x: number, y: number, z: number,
  width: number, height: number, depth: number, yaw?: number, lean?: number) => void
type Patch = (material: T.Material, rings: Point[][], y: number) => void
const paint = (color: string) => new T.MeshStandardMaterial({ color, roughness: .88 })
const metal = paint('#445b58'), seat = paint('#34413d'), oak = paint('#a67e52')
const slide = new T.MeshStandardMaterial({ color: '#bfc6c3', metalness: .40, roughness: .42 })
const edging = paint('#8c8d79')
const accents = ['#9d4942', '#ce9f43', '#4b827d', '#436982'].map(paint)

export function playgroundMaterials() {
  function surface(color: string, seed: number) {
    const map = canvasTexture(192, 192, ctx => {
      const grit = randomSeed(seed)
      ctx.fillStyle = color; ctx.fillRect(0,0,192,192)
      for (let i=0; i<19000; i++) {
        const shade = grit()
        ctx.fillStyle = shade < .32 ? '#49352928' : shade < .65 ? '#fff3ce2b' : '#30313014'
        ctx.fillRect(grit()*192,grit()*192,.45+grit()*1.8,.4+grit()*1.5)
      }
    })
    map.wrapS = map.wrapT = T.RepeatWrapping
    return new T.MeshStandardMaterial({ map, roughness: .98, side: T.DoubleSide })
  }
  return { sand: surface('#ad9675',2091), rubber: ['#986b5b','#827d59','#697e70'].map((color,i)=>surface(color,1799+i*593)) }
}

export function addCourtyards(box: Place, patch: Patch, collision: ReturnType<typeof createStreetCollision>,
  surfaces: ReturnType<typeof playgroundMaterials>, path: (a: Point, b: Point) => void,
  shrub: (at: Point, seed: number) => void) {
  for (const [index, area] of district.areas.filter(a => a.kind === 'playground' || a.kind === 'fitness_station').entries()) {
    const [l,n,r,s] = extent(area.rings[0])
    const cx = (l+r)/2, cz = (n+s)/2
    const [a,b] = area.rings[0].slice(1).map((b,i) => [area.rings[0][i],b] as const)
      .reduce((long, pair) => Math.hypot(pair[0][0]-pair[1][0],pair[0][1]-pair[1][1]) >
        Math.hypot(long[0][0]-long[1][0],long[0][1]-long[1][1]) ? pair : long)
    const yaw = Math.atan2(a[1]-b[1],b[0]-a[0])
    const c = Math.cos(yaw), sn = Math.sin(yaw)
    const color = accents[index % accents.length], highlight = accents[(index+1) % accents.length]
    const rubber = surfaces.rubber[index % surfaces.rubber.length]
    const local = (x: number,z: number): Point => [cx+c*x+sn*z,cz-sn*x+c*z]
    const candidates: Point[] = [[0,0]]
    for (let distance=3.3; distance<=Math.max(r-l,s-n)/2; distance+=2.7)
      for (let direction=0; direction<8; direction++) {
        const angle=(direction+index%4)*Math.PI/4
        candidates.push([Math.cos(angle)*distance,Math.sin(angle)*distance])
      }
    const occupied: { x:number; z:number; w:number; d:number }[] = []
    function place(w: number,d: number, build: (part: Place, hit: (x:number,z:number,w:number,d:number,h:number)=>void,
      mat: (w:number,d:number)=>void)=>void, facePlay = false) {
      // Check and reserve the rotated footprint, including the bin beside each bench.
      const slots = facePlay ? candidates.slice(1).reverse() : candidates
      const slot = slots.map(([x,z]) => {
        const across = facePlay && Math.abs(x) > Math.abs(z)
        const turn = !facePlay ? 0 : across ? Math.sign(x)*Math.PI/2 : z<0 ? Math.PI : 0
        return {x,z,turn,w:across?d:w,d:across?w:d}
      }).find(({x,z,w,d}) => {
        if (occupied.some(p=>Math.abs(p.x-x)<(p.w+w)/2+.8 && Math.abs(p.z-z)<(p.d+d)/2+.8)) return false
        return [-.5,0,.5].every(i => [-.5,0,.5].every(j => {
          const at = local(x+w*i,z+d*j)
          return inArea(at,area.rings) && roadClearance(at,.36) && pathClearance(at,.87) &&
            !collision.blocked(...at,0,.28)
        }))
      })
      if (!slot) return false
      const {x,z,turn} = slot
      occupied.push(slot)
      const point = (u:number,v:number) => local(x+Math.cos(turn)*u+Math.sin(turn)*v,z-Math.sin(turn)*u+Math.cos(turn)*v)
      const part: Place = (material, u,h,v,wide,high,deep,angle=0,tilt=0) => {
        const [px,pz] = point(u,v)
        box(material,px,h,pz,wide,high,deep,yaw+turn+angle,tilt)
      }
      const hit = (u:number,v:number,wide:number,deep:number,h:number) =>
        collision.box(...point(u,v),wide,deep,h,yaw+turn)
      const mat = (wide: number, deep: number) => {
        const oval = (extra: number) => Array.from({length:24},(_,i) =>
          local(x+(wide/2+extra)*Math.cos(i*Math.PI/12),z+(deep/2+extra)*Math.sin(i*Math.PI/12)))
        if (wide+.50 <= w && deep+.50 <= d) patch(surfaces.sand,[oval(.24)],.0215)
        patch(rubber,[oval(0)],.027)
      }
      build(part,hit,mat)
      return true
    }

    if (area.kind === 'playground') {
      place(6.7,3.8,(part,hit,mat) => {
        mat(5.96,3.25)
        for (const x of [-1.52,-.13]) for (const z of [-.67,.67]) {
          part(color,x,1.14,z,.105,2.24,.105)
          part(highlight,x,2.28,z,.15,.13,.15)
        }
        part(oak,-.82,1.18,0,1.59,.12,1.52)
        part(highlight,-.82,2.26,0,1.90,.12,1.78,0,.084)
        part(color,-.81,1.58,-.70,1.49,.62,.074)
        for (const x of [-1.39,-1.11,-.83,-.55,-.27]) part(metal,x,1.57,.70,.043,.66,.047)
        part(highlight,-.82,1.93,.70,1.62,.075,.09)
        part(slide,1.12,.66,0,2.73,.060,.63,0,-.415)
        for (const z of [-.34,.34]) part(color,1.12,.73,z,2.72,.11,.057,0,-.415)
        part(slide,2.67,.115,0,.68,.056,.65,0,-.08)
        for (const z of [-.33,.33]) {
          part(color,-1.98,.66,z,1.38,.074,.07,0,.84)
          for (let step=0;step<4;step++) part(oak,-2.36+step*.23,.21+step*.25,z,.17,.065,.69)
        }
        hit(-.82,0,1.48,1.40,2.20)
        hit(1.05,0,2.38,.68,1.04)
        hit(-1.95,0,.99,.73,1.13)
      })
      place(5.3,4.0,(part,hit,mat) => {
        mat(4.78,3.47)
        for (const x of [-1.96,1.96]) for (const side of [-1,1]) {
          part(color,x,1.04,side*.54,.075,2.29,.078,Math.PI/2, -side*.43)
          hit(x,side*1,.13,.14,1.95)
        }
        part(color,0,2.14,0,4.13,.09,.09)
        for (const x of [-.96,.96]) {
          for (const side of [-1,1]) {
            part(metal,x+side*.225,1.35,0,.024,1.54,.026)
            for (let link=0;link<9;link++) part(edging,x+side*.225,.69+link*.157,0,.043,.035,.038)
          }
          part(seat,x,.55,0,.55,.09,.29)
          hit(x,0,.55,.29,.63)
        }
      })
      place(3.55,3.55,(part,hit,mat) => {
        mat(3.45,3.4)
        part(surfaces.sand,0,.085,0,2.63,.105,2.63)
        for (const side of [-1,1]) {
          part(oak,side*1.35,.20,0,.20,.32,2.93)
          part(highlight,0,.20,side*1.35,2.92,.32,.20)
          part(oak,side*1.35,.363,0,.37,.075,2.97)
        }
        hit(0,0,2.87,2.87,.39)
      })
      place(4.5,2.4,(part,hit,mat) => {
        mat(3.96,1.9)
        part(metal,0,.38,0,.30,.71,.40)
        part(color,0,.74,0,3.72,.11,.13,0,.11)
        for (const side of [-1,1]) {
          part(oak,side*1.61,.80+side*.18,0,.49,.10,.34,0,.11)
          part(highlight,side*1.32,1.05+side*.14,0,.06,.42,.27)
        }
        hit(0,0,3.73,.44,.92)
      })
    } else {
      place(6.15,3.6,(part,hit,mat) => {
        mat(5.9,3.5)
        for (const [i,x] of [-2.30,-.79,.72,2.22].entries()) {
          const high = i===0 ? 1.48 : i===1 ? 1.85 : 2.37
          part(metal,x,high/2,0,.09,high,.09)
          part(color,x,high-.02,0,.13,.16,.13)
          hit(x,0,.12,.12,high)
          if (i===0) continue
          part(highlight,x-.75,Math.min(high,i===1?1.48:i===2?1.85:2.37),0,1.54,.06,.06)
        }
        for (const z of [-.70,.70]) part(edging,0,.095,z,4.6,.105,.05)
      })
    }
    if (!occupied.length) place(2.5,2.4,(part,hit,mat) => {
      mat(2.0,1.89)
      part(metal,0,.33,0,.18,.63,.24)
      part(color,0,.63,0,1.19,.25,.36)
      part(highlight,.45,.82,0,.34,.33,.31)
      hit(0,0,1.25,.42,.98)
    })
    const islands = [...occupied]
    if (Math.min(r-l,s-n)>16) for (const [i,island] of islands.entries()) {
      if (!i) continue
      const neighbour = islands.slice(0,i).reduce((result, candidate) =>
        Math.hypot(candidate.x-island.x,candidate.z-island.z)<Math.hypot(result.x-island.x,result.z-island.z)?
          candidate:result)
      const a=local(island.x,island.z),b=local(neighbour.x,neighbour.z)
      if ([.3,.55,.8].every(t=>inArea([T.MathUtils.lerp(a[0],b[0],t),T.MathUtils.lerp(a[1],b[1],t)],area.rings))) path(a,b)
    }
    for (let i=0;i<2;i++) place(2.85,1.7,(part,hit) => {
      part(edging,.15,.016,0,2.52,.04,.86)
      for (const x of [-.75,.75]) part(metal,x,.25,0,.085,.47,.42)
      for (const x of [-.81,.81]) part(metal,x,.65,.215,.055,.49,.05)
      for (const z of [-.18,-.06,.06,.18]) part(oak,0,.46,z,1.94,.054,.107)
      for (const y of [.72,.88]) part(oak,0,y,.215,1.94,.12,.053)
      hit(0,0,1.95,.49,.94)
      part(color,1.19,.33,.06,.31,.62,.33)
      part(metal,1.19,.66,.06,.34,.052,.36)
      hit(1.19,.06,.33,.35,.67)
    },true)
    if (Math.max(r-l,s-n)>25) for (let i=0;i<3;i++) place(3.85,1.8,(part,hit) => {
      part(edging,0,.115,0,3.10,.17,1.08)
      part(surfaces.sand,0,.201,0,2.88,.028,.91)
      const slot = occupied.at(-1)!
      for (let j=0;j<3;j++) shrub(local(slot.x+(j-1)*.92,slot.z),index*1979+i*389+j*157)
      hit(0,0,3.10,1.08,.24)
    })

  }
}
