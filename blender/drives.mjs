// Share the actual building cuts with Blender, including slanted thresholds.
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'

const server = await createServer({configFile:false, server:{middlewareMode:true,hmr:false,ws:false},
  optimizeDeps:{noDiscovery:true}})
try {
  const {district,buildingPassages,inArea} = await server.ssrLoadModule('/src/sikeyrosa/district.ts')
  const {throughPoint,crossingIntervals} = await server.ssrLoadModule('/src/sikeyrosa/building-passages.ts')
  const routes = [...buildingPassages.values()].flat().filter(p=>p.drive)
  const drives = routes.map(p=>{
    const house = district.buildings.find(o=>o.id===p.building)
    const cuts = [-.5,0,.5].map(t=>{
      const a=throughPoint(p,0,t*p.width), b=throughPoint(p,1,t*p.width)
      const sections=crossingIntervals(a,b,house.rings,inArea)
      if (sections.length!==1) throw Error('Ambiguous passage at '+p.building)
      return sections[0].map(v=>v*Math.hypot(a[0]-b[0],a[1]-b[1]))
    })
    return {...p,cuts,number:house.number.match(/^\d+/)[0]}
  })
  await mkdir('dist',{recursive:true})
  await writeFile('dist/drives.json',JSON.stringify(drives,null,2))
  console.log('Prepared',routes.length,'driveways for Blender')
} finally { await server.close() }
