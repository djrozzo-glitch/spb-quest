import assert from 'node:assert/strict'
import { createServer } from 'vite'

export async function verifyStreets(nodes, vertices, parks) {
  const server = await createServer({configFile:false, server:{middlewareMode:true,hmr:false,ws:false},
    optimizeDeps:{noDiscovery:true}})
  try {
    const {district, buildingPassages} = await server.ssrLoadModule('/src/sikeyrosa/district.ts')
    const {createStreetCollision} = await server.ssrLoadModule('/src/sikeyrosa/street-collision.ts')
    const {asphaltStrips, stripeCorners, zebraMarkings, crossingWalkway, benchPlacement, placeTrafficSignals} =
      await server.ssrLoadModule('/src/sikeyrosa/street-layout.ts')
    const {fitPaint, paintRun} = await server.ssrLoadModule('/src/sikeyrosa/rave-art.ts')
    const {default:tiles} = await server.ssrLoadModule('/src/sikeyrosa/assets/spray.json')
    assert.equal(new Set(tiles.map(t=>t.name)).size,8)
    assert.equal(new Set(tiles.map(t=>t.style)).size,16)
    for (const [width,height] of [[1,2],[2,1.3],[5,.8]]) {
      const next = paintRun(2007)
      const names = []
      for (const [id,t] of tiles.entries()) {
        const p = fitPaint(id,width,height)
        assert.ok(p.u>=0 && p.v>=0 && p.u+p.w<=1 && p.v+p.h<=1, t.style)
        assert.ok(p.width>0 && p.width<=width+1e-6 && p.height>0 && p.height<=height+1e-6)
        assert.ok(Math.abs(p.width/p.height-t.w/t.h)<1e-6, 'Distorted artwork '+t.style)
        const artist = tiles[next(width,height).id].name
        assert.ok(!names.slice(-2).includes(artist), 'Adjacent pieces by '+artist)
        names.push(artist)
      }
    }

    const marks = zebraMarkings.flatMap(m => m.stripes)
    for (const id of ['game/school-west','way/131620433','way/131620443','way/131620449']) {
      assert.ok(zebraMarkings.some(m => m.line.id===id && m.stripes.length>=14), 'Missing lanes at '+id)
    }
    for (const {line} of zebraMarkings) if (line.id.startsWith('game/junction-')) {
      const links = crossingWalkway(line)
      assert.notEqual(links[0],links[1])
      assert.notEqual(links.at(-1),links.at(-2))
    }
    for (const stripe of marks) {
      const [x,z] = stripe.at
      // Three service roads at the fork south of Sikeyrosa. No stripe belongs here.
      assert.ok(Math.hypot(x-626,z-116)>10)
      for (const [px,pz] of [stripe.at,...stripeCorners(stripe)]) {
        assert.ok(asphaltStrips.some(({a,tx,tz,half,length,line}) => {
          if (line.kind!=='road' || (!line.name && line.width<5.2)) return false
          const dx=px-a[0], dz=pz-a[1], u=dx*tx+dz*tz
          return u>=-1e-6 && u<=length+1e-6 && Math.abs(dx*tz-dz*tx)<=half+1e-6 &&
            Math.abs(Math.cos(stripe.yaw)*tx-Math.sin(stripe.yaw)*tz)<.47
        }), 'Stripe off the carriageway at '+[px,pz])
      }
    }

    const collision = createStreetCollision()
    const seats = nodes.filter(n=>n.extras.bench_id)
    const sources = district.points.filter(p=>p.kind==='bench')
    assert.equal(seats.length,sources.length)
    for (const p of sources) {
      const n = seats.find(n=>n.extras.bench_id===p.id)
      assert.ok(n && !n.extras.skate_only && !n.extras.block_size, p.id)
      const [x,y,z] = n.translation
      const [rx,ry,rz,rw] = n.rotation ?? [0,0,0,1]
      const yaw = 2*Math.atan2(ry,rw)
      const place = benchPlacement(p.at,collision.blocked)
      assert.ok(place && Math.hypot(x-place.x,z-place.z)<.001 && Math.cos(yaw-place.yaw)>.999999,
        'Bench and game collision disagree at '+p.id)
      assert.ok(Math.hypot(y,rx,rz)<.001)
      for (const {kind,at:[px,pz]} of district.points) {
        if (!['tree','street_lamp','telephone','waste_basket'].includes(kind)) continue
        const u=(px-x)*Math.cos(yaw)-(pz-z)*Math.sin(yaw)
        const v=(px-x)*Math.sin(yaw)+(pz-z)*Math.cos(yaw)
        assert.ok(Math.abs(u)>1.30 || v<-.8 || v>1.17, kind+' at bench '+p.id)
      }
      assert.ok(vertices(n).filter(([,h])=>h>.76).every(([,,depth])=>depth<0), 'Reversed backrest '+p.id)
      collision.box(x,z,1.76,.54,1,yaw)
    }
    const courtSeats = nodes.filter(n=>n.extras.skate_only && n.name.startsWith('Bench'))
    assert.ok(courtSeats.length>=parks.length)
    for (const seat of courtSeats) {
      const [x,y,z] = seat.translation
      const park = parks.find(([l,n,r,s]) => x>=l+.88 && x<=r-.88 && z>=n+.27 && z<=s-.27)
      assert.ok(park && Math.abs(y)<.001 && seat.extras.block_size)
      const mid = (park[1]+park[3])/2
      assert.ok(vertices(seat).filter(([,h])=>h>.76).every(([,,depth])=>depth*(z-mid)>0),
        'Bench faces away from the skate park at '+[x,z])
    }
    const signals = placeTrafficSignals(collision.blocked)
    assert.ok(signals.some(s=>s.kind==='pedestrian') && signals.some(s=>s.kind==='vehicle'))
    // Test the southern courtyard against the same oriented blocks as installArt.
    const yawOf = n => n.rotation ? 2*Math.atan2(n.rotation[1],n.rotation[3]) : 0
    for (const n of nodes.filter(n=>n.extras.block_size)) {
      const [x,,z] = n.translation ?? [0,0,0]
      const [w,d,h] = n.extras.block_size
      const [sx,sy,sz] = n.scale ?? [1,1,1]
      collision.box(x,z,w*Math.abs(sx),d*Math.abs(sz),h*Math.abs(sy),yawOf(n))
    }
    const entries = nodes.filter(n=>n.extras.south_entry)
    const walks = nodes.filter(n=>n.extras.south_walk)
    assert.equal(entries.length,14)
    assert.equal(walks.length,14)
    for (const house of [13,15]) for (let i=1;i<=7;i++) {
      const id = house+'-'+i
      const door = entries.find(n=>n.extras.south_entry===id)
      const walk = walks.find(n=>n.extras.south_walk===id)
      assert.ok(door?.extras.block_size && walk && !door.extras.skate_only && !walk.extras.skate_only, id)
      const [x,,z] = walk.translation
      const angle = yawOf(walk), c = Math.cos(angle), s = Math.sin(angle)
      const depth = door.extras.block_size[1]
      assert.ok(Math.cos(angle-yawOf(door))>.999999)
      assert.ok(Math.hypot(x+s*depth/2-door.translation[0],z+c*depth/2-door.translation[2])<.001,id)
      const [offset,length] = walk.extras.walk_end
      const points = vertices(walk)
      assert.ok(points.some(([u,,v])=>Math.abs(u-offset)<.001 && v>length-.25),id)
      for (let t=depth+.40;t<length;t+=.19) {
        const u = offset*(t-1.58)/(length-1.58)
        assert.ok(!collision.blocked(x+s*t+c*u,z+c*t-s*u,0,.33),'Blocked walk '+id+' at '+t)
      }
    }
    const {startSkate, southYard, updateSkate} = await server.ssrLoadModule('/src/sikeyrosa/skate.ts')
    const {throughPoint} = await server.ssrLoadModule('/src/sikeyrosa/building-passages.ts')
    const drives = [...buildingPassages.values()].flat().filter(p=>p.drive)
    const portals = nodes.filter(n=>n.extras.drive_house)
    assert.ok(drives.length >= 23)
    assert.equal(drives.length,portals.length)
    for (const p of drives) {
      const match = portals.find(n=>n.extras.drive_house===p.building &&
        Math.hypot(n.translation[0]-p.from[0],n.translation[2]-p.from[1])<.001)
      const length = Math.hypot(p.from[0]-p.to[0],p.from[1]-p.to[1])
      assert.ok(match && Math.abs(match.extras.drive_width-p.width)<.001 &&
        Math.abs(match.extras.drive_length-length)<.001,'Misaligned drive at '+p.building)
      for (const across of [.5-p.width/2,0,p.width/2-.5]) {
        for (let at=0;at<=length;at+=.2) {
          const [x,z] = throughPoint(p,at/length,across)
          assert.ok(!collision.blocked(x,z,0,.33),'Drive at '+[p.building,x,z])
        }
      }
      for (const side of [0,1]) {
        const [x,z] = throughPoint(p,side)
        const [tx,tz] = throughPoint(p,1-side)
        const yaw = Math.atan2(x-tx,z-tz)
        const board = Object.assign(startSkate(),{x,z,yaw,clearX:x,clearZ:z,speed:9})
        for (let i=0;i<length*10 && Math.hypot(board.x-tx,board.z-tz)>.25;i++) {
          updateSkate(board,{push:true,steer:0,reverse:false},1/60,collision.blocked)
        }
        assert.ok(Math.hypot(board.x-tx,board.z-tz)<=.25,'Cannot traverse '+p.building+' from '+[x,z])
      }
    }
    console.log('Verified',drives.length,'drives in both directions')
    for (const hz of [30,60,120]) {
      const board = Object.assign(startSkate(),southYard,{clearX:southYard.x,clearZ:southYard.z})
      let spin = false
      for (let frame=0;frame<4*hz;frame++) {
        const action = board.air && !spin ? 'spin' : undefined
        if (action) spin = true
        updateSkate(board,{push:true,steer:0,reverse:false,action},1/hz,collision.blocked)
      }
      assert.ok(spin && board.landed && !board.air && !board.collision && board.x>618,'Yard run at '+hz+' fps')
      assert.equal(board.last?.label,'Спин 360°')
    }
    console.log('Verified',entries.length,'entrances, clear paths and a rolling 360 at 30/60/120 fps')
    console.log('Verified', zebraMarkings.length, 'crossings,', marks.length, 'stripes,',
      seats.length, 'street benches and', courtSeats.length, 'skate park benches')
  } finally { await server.close() }
}
