import assert from 'node:assert/strict'
import { createServer } from 'vite'

export async function verifyStreets(nodes, vertices, parks) {
  const server = await createServer({configFile:false, server:{middlewareMode:true,hmr:false,ws:false},
    optimizeDeps:{noDiscovery:true}})
  try {
    const {district} = await server.ssrLoadModule('/src/sikeyrosa/district.ts')
    const {createStreetCollision} = await server.ssrLoadModule('/src/sikeyrosa/street-collision.ts')
    const {asphaltStrips, stripeCorners, zebraMarkings, crossingWalkway, benchPlacement, placeTrafficSignals} =
      await server.ssrLoadModule('/src/sikeyrosa/street-layout.ts')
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
    console.log('Verified', zebraMarkings.length, 'crossings,', marks.length, 'stripes,',
      seats.length, 'street benches and', courtSeats.length, 'skate park benches')
  } finally { await server.close() }
}
