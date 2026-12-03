import type { Building, Line, Point } from './district'

export type GroundPassage = {
  building: string
  from: Point
  to: Point
  width: number
  height: number
  inside: readonly [number, number]
  access?: Point[]
}
type Interval = [number, number]
type Contains = (point: Point, rings: Point[][]) => boolean
const width = 3.65
const headroom = 2.67

export const atFraction = (a: Point, b: Point, fraction: number): Point =>
  [a[0]+(b[0]-a[0])*fraction,a[1]+(b[1]-a[1])*fraction]

export function crossingIntervals(a: Point, b: Point, rings: Point[][], contains: Contains): Interval[] {
  const dx=b[0]-a[0], dz=b[1]-a[1]
  const breaks=[0,1]
  for (const ring of rings) for (let i=1;i<ring.length;i++) {
    const [x,z]=ring[i-1], [ex,ez]=ring[i]
    const tx=ex-x, tz=ez-z, cross=dx*tz-dz*tx
    if (Math.abs(cross)<1e-8) continue
    const t=((x-a[0])*tz-(z-a[1])*tx)/cross
    const u=((x-a[0])*dz-(z-a[1])*dx)/cross
    if (t>0 && t<1 && u>=0 && u<=1 && !breaks.some(value=>Math.abs(value-t)<1e-7)) breaks.push(t)
  }
  breaks.sort((a,b)=>a-b)
  return breaks.slice(1).flatMap((hi,i) => {
    const lo=breaks[i]
    return contains(atFraction(a,b,(lo+hi)/2),rings) ? [[lo,hi]] : []
  })
}

export function throughPoint(passage: GroundPassage, fraction: number, across = 0): Point {
  const [x,z]=atFraction(passage.from,passage.to,fraction)
  const dx=passage.to[0]-passage.from[0], dz=passage.to[1]-passage.from[1]
  const length=Math.hypot(dx,dz)
  return [x-dz/length*across,z+dx/length*across]
}

function passageCoordinates(passage: GroundPassage, [x,z]: Point): Point {
  const dx=passage.to[0]-passage.from[0], dz=passage.to[1]-passage.from[1]
  const length=Math.hypot(dx,dz)
  const u=x-passage.from[0], v=z-passage.from[1]
  return [(u*dx+v*dz)/length,(-u*dz+v*dx)/length]
}

export function insidePassage(passage: GroundPassage, point: Point) {
  const [along,across]=passageCoordinates(passage,point)
  return along>=0 && along<=distance(passage.from,passage.to) && Math.abs(across)<passage.width/2
}

export function wallOpenings(a: Point,b: Point,passages: readonly GroundPassage[]): Interval[] {
  return passages.flatMap(passage => {
    const [ax,az]=passageCoordinates(passage,a), [bx,bz]=passageCoordinates(passage,b)
    let low=0, high=1
    for (const [start,end,min,max] of [[ax,bx,0,distance(passage.from,passage.to)],
      [az,bz,-passage.width/2,passage.width/2]]) {
      const delta=end-start
      if (Math.abs(delta)<1e-8) {
        if (start<min || start>max) return []
        continue
      }
      const first=(min-start)/delta, second=(max-start)/delta
      low=Math.max(low,Math.min(first,second))
      high=Math.min(high,Math.max(first,second))
    }
    return high-low>1e-5 ? [[low,high] satisfies Interval] : []
  }).sort((a,b)=>a[0]-b[0])
}

export function clipPassageFace(passage: GroundPassage, polygon: Point[]) {
  const edges = [
    (point:Point)=>passageCoordinates(passage,point)[0],
    (point:Point)=>distance(passage.from,passage.to)-passageCoordinates(passage,point)[0],
    (point:Point)=>passage.width/2+passageCoordinates(passage,point)[1],
    (point:Point)=>passage.width/2-passageCoordinates(passage,point)[1],
  ]
  for (const distance of edges) {
    const next:Point[]=[]
    for (const [i,point] of polygon.entries()) {
      const previous=polygon[(i+polygon.length-1)%polygon.length]
      const a=distance(previous),b=distance(point)
      if ((a<0)!==(b<0)) next.push(atFraction(previous,point,a/(a-b)))
      if (b>=0) next.push(point)
    }
    polygon=next
    if (polygon.length<3) return []
  }
  return polygon
}

export function partitionWall(openings: readonly Interval[]) {
  const cuts=[...new Set([0, ...openings.flat(), 1])].sort((a,b)=>a-b)
  return cuts.slice(1).map((end,i) => {
    const start=cuts[i], mid=(start+end)/2
    return {start,end,open:openings.some(([lo,hi])=>lo<mid && mid<hi)}
  })
}

const distance = (a: Point,b: Point) => Math.hypot(b[0]-a[0],b[1]-a[1])
const hospital='relation/1263556'
const cornerRoute: Point[][] = [
  [[905.8,-298.1],[899,-291],[894,-285],[862,-285],[865,-281.4],[884,-256],[883.7,-250.5]],
]
export const cornerWalkways=cornerRoute

export function groundPassages(buildings: Building[], lines: Line[], contains: Contains) {
  const result=new Map<string,GroundPassage[]>()
  const routes=lines.filter(line=>['footway','path','pedestrian','cycleway','road'].includes(line.kind))
    .flatMap(line=>line.points.slice(1).map((end,i)=>[line.points[i],end] as const))
  function nearPath(point: Point,radius: number) {
    return routes.some(([a,b])=>{
      if (point[0]<Math.min(a[0],b[0])-radius || point[0]>Math.max(a[0],b[0])+radius ||
        point[1]<Math.min(a[1],b[1])-radius || point[1]>Math.max(a[1],b[1])+radius) return false
      const x=b[0]-a[0],z=b[1]-a[1],t=Math.max(0,Math.min(1,((point[0]-a[0])*x+(point[1]-a[1])*z)/(x*x+z*z||1)))
      return distance(point,atFraction(a,b,t))<radius
    })
  }
  const eligible = buildings.filter(b=>!['roof','canopy','garages','garage','service','shed'].includes(b.kind))
  const bounds = eligible.map(b=>({ building:b, left:Math.min(...b.rings[0].map(p=>p[0])),
    right:Math.max(...b.rings[0].map(p=>p[0])), north:Math.min(...b.rings[0].map(p=>p[1])),
    south:Math.max(...b.rings[0].map(p=>p[1])) }))
  function otherBuilding(building: Building, point: Point) {
    return bounds.some(({building:b,left,right,north,south})=>b!==building && point[0]>=left &&
      point[0]<=right && point[1]>=north && point[1]<=south && contains(point,b.rings))
  }
  function attachToPath(building: Building, point: Point) {
    let best=9.0, match=point
    for (const [a,b] of routes) {
      if (point[0]<Math.min(a[0],b[0])-best || point[0]>Math.max(a[0],b[0])+best ||
        point[1]<Math.min(a[1],b[1])-best || point[1]>Math.max(a[1],b[1])+best) continue
      const x=b[0]-a[0],z=b[1]-a[1],t=Math.max(0,Math.min(1,((point[0]-a[0])*x+(point[1]-a[1])*z)/(x*x+z*z||1)))
      const target=atFraction(a,b,t), gap=distance(point,target)
      if (gap>=best || [.15,.3,.45,.6,.75,.9,1].some(f=>{
        const at=atFraction(point,target,f)
        return contains(at,building.rings)||otherBuilding(building,at)
      })) continue
      best=gap
      match=target
    }
    return match
  }
  function add(building: Building,a: Point,b: Point,limit: number, source: 'mapped' | 'corner' | 'authored' = 'mapped') {
    const length=distance(a,b)
    if (length<5 || length>67) return false
    const sections=crossingIntervals(a,b,building.rings,contains)
    if (sections.length!==1) return false
    const [start,end]=sections[0]
    if (start*length<1.6 || (1-end)*length<1.6 || (end-start)*length<2.8 || (end-start)*length>limit) return false
    const previous=result.get(building.id)??[]
    const from=source==='authored'?a:atFraction(a,b,Math.max(0,start-3.7/length))
    const to=source==='authored'?b:atFraction(a,b,Math.min(1,end+3.7/length))
    const span=crossingIntervals(from,to,building.rings,contains)[0]
    const passage:GroundPassage={building:building.id,from,to,width,height:headroom,inside:span}
    const middle=throughPoint(passage,(span[0]+span[1])/2)
    if (previous.some(other=>distance(middle,throughPoint(other,(other.inside[0]+other.inside[1])/2))<8)) return false
    if (![0,1].every(t=>[-1.45,0,1.45].every(side=>{
      const point=throughPoint(passage,t,side)
      return !contains(point,building.rings) && !otherBuilding(building,point)
    }))) return false
    if (source==='corner') passage.access=[attachToPath(building,from),from,to,attachToPath(building,to)]
    result.set(building.id,[...previous,passage])
    return true
  }
  const block=eligible.find(b=>b.id===hospital)
  if (block) {
    const way=cornerWalkways[0]
    add(block,way[2],way[3],22,'authored')
    add(block,way[4],way[5],22,'authored')
  }
  for (const {building,left,right,north,south} of bounds) {
    if (right-left<8 || south-north<8 || building.id===hospital) continue
    for (const [a,b] of routes) {
      if (Math.max(a[0],b[0])<left || Math.min(a[0],b[0])>right ||
        Math.max(a[1],b[1])<north || Math.min(a[1],b[1])>south) continue
      if (contains(a,[building.rings[0]]) || contains(b,[building.rings[0]])) continue
      add(building,a,b,17)
      if ((result.get(building.id)?.length??0)>=3) break
    }
    const ring=building.rings[0]
    const winding=Math.sign(ring.slice(1).reduce((sum,b,i)=>sum+ring[i][0]*b[1]-b[0]*ring[i][1],0))
    for (let i=1;i<ring.length-1;i++) {
      if ((result.get(building.id)?.length??0)>=3) break
      const a=ring[i-1],b=ring[i],c=ring[i+1]
      const ab=distance(a,b),bc=distance(b,c)
      if (ab<8 || bc<8 || !nearPath(b,11)) continue
      const x1=(b[0]-a[0])/ab,z1=(b[1]-a[1])/ab,x2=(c[0]-b[0])/bc,z2=(c[1]-b[1])/bc
      if ((x1*z2-z1*x2)*winding>-.72) continue
      for (const [tx,tz,alongX,alongZ] of [[x1,z1,x2,z2],[-x2,-z2,-x1,-z1]]) {
        const x=b[0]+alongX*3.35,z=b[1]+alongZ*3.35
        const start:Point=[x-tx*4,z-tz*4]
        if (contains(start,[ring])) continue
        for (const length of [9,13,17,21]) {
          const end:Point=[x+tx*length,z+tz*length]
          if (!contains(end,[ring]) && nearPath(end,9) && add(building,start,end,13,'corner')) break
        }
      }
    }
  }
  return result
}
