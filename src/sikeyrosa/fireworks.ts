import * as T from 'three'

// One immutable buffer for a whole salvo. Sample the ballistic path at earlier
// times for the tails, so their length doesn't depend on the frame rate.
export function fireworks(scene: T.Scene, mobile: boolean) {
  const starts: number[] = [], velocities: number[] = [], particles: number[] = []
  const colors: number[] = []
  const rockets = [
    // bearing, altitude, delay, radius, core and outer shell
    [.06, .235, 0, 36, 0xffc270, 0xff1649],
    [-.15, .216, .54, 27, 0xc3eeff, 0x0dcfff],
    [.245, .201, 1.08, 26, 0xff5523, 0xffbc36],
    [-.059, .246, 2.1, 32, 0xffb871, 0x945bff],
    [.11, .219, 2.39, 25, 0x80eaff, 0xff603a],
  ]
  const color = new T.Color()
  const count = mobile ? 74 : 125
  const samples = mobile ? 10 : 16
  const range = 315
  for (const [angle, altitude, delay, radius, core, edge] of rockets) {
    for (let i = -2; i < count; i++) {
      const t = i / count
      const y = 1 - 2 * t, r = Math.sqrt(Math.max(0, 1 - y*y))
      const inner = i % 4 === 1
      const power = radius * (inner ? .55 : 1) * (.8 + Math.random() * .45)
      const phase = i * 2.399963
      const life = 1.42 + Math.random() * 1.04
      color.set(i < 0 ? 0xffbc66 : inner ? core : edge).convertLinearToSRGB()
      const n = i === -2 ? 1 : i === -1 ? 50 : samples
      for (let j = 0; j < n; j++) {
        starts.push(range*Math.sin(angle), range*altitude, -range*Math.cos(angle))
        velocities.push(power*r*Math.cos(phase), power*y, power*r*Math.sin(phase))
        particles.push(delay, i, j / n, life)
        colors.push(color.r, color.g, color.b)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(starts, 3))
  geo.setAttribute('velocity', new T.Float32BufferAttribute(velocities, 3))
  geo.setAttribute('spark', new T.Float32BufferAttribute(particles, 4))
  geo.setAttribute('tint', new T.Float32BufferAttribute(colors, 3))
  const uniforms = { lift: {value:0}, elapsed: {value:0}, scale: {value:1} }
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, toneMapped:false, uniforms,
    vertexShader:`
      attribute vec3 velocity, tint;
      attribute vec4 spark;
      uniform float elapsed, scale, lift;
      varying vec4 light;
      void main() {
        float age = elapsed - spark.x - 1.15;
        float tail = spark.z;
        float t = age - tail * .4;
        float fade = 1. - tail;
        float size = 6.2 * (1.-.52*tail);
        vec3 p = position;
        p.y += lift;
        vec3 rgb = tint;
        if (spark.y < -1.5) {
          size = 140.;
          fade *= .45 * max(0., 1.-abs(age)*3.2);
        } else if (spark.y < 0.) {
          float h = clamp(1.+t/1.15,0.,1.);
          p.y *= h*(1.72-.72*h);
          p.x -= 8.*(1.-h);
          fade *= step(t,0.) * step(0.,h-.02);
        } else {
          p += velocity * (1. - exp(-1.85 * max(0., t)));
          p.y -= 5.7*t*t;
          p.x += 1.7*t*t;
          fade *= step(0., t) * (1. - smoothstep(.3, spark.w, age));
          fade *= .86+.14*cos(spark.y+age*29.);
          rgb = mix(rgb, vec3(1.,.51,.19), .52*smoothstep(.57,2.,age));
          size *= 1. + .53*exp(-4.*max(t,0.));
        }
        light = vec4(rgb,fade);
        vec4 mv = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = fade > .01 ? clamp(size*scale*315./max(1.,-mv.z),1.6,160.) : 1.;
      }
    `,
    fragmentShader:`
      varying vec4 light;
      void main(){
        vec2 v = gl_PointCoord*2.-1.;
        float d = dot(v,v);
        gl_FragColor = vec4(light.rgb + vec3(.24)*exp(-23.*d),
          light.a * (exp(-5.*d)*.58+exp(-20.*d)*.68));
      }
    `,
  })
  const show = new T.Points(geo,material)
  show.name = 'Озерки • вечерний салют'
  show.frustumCulled = show.visible = false
  show.renderOrder = 1
  scene.add(show)
  let launch = -Infinity, next = -Infinity
  const direction = new T.Vector3()
  return (camera:T.Camera, time:number, enabled:boolean) => {
    if (!enabled) {
      next = -Infinity
      show.visible = false
      return
    }
    if (time >= next || time < launch) {
      launch = time
      next = time + 12 + Math.random()*6
      // Set the launch site once. Turning away leaves the sparks over the same roofs.
      camera.getWorldDirection(direction)
      // The starting park has a clear eastward sightline between its towers.
      const park = Math.hypot(camera.position.x-552,camera.position.z+94) < 21 && direction.x > .7
      uniforms.lift.value = Math.max(0, direction.y)*590
      show.rotation.y = (park ? -Math.PI/2-.024 : Math.atan2(-direction.x,-direction.z)) + Math.random()*.08-.04
      show.position.set(camera.position.x,0,camera.position.z)
    }
    show.visible = time-launch < 6
    uniforms.elapsed.value = time-launch
    uniforms.scale.value = Math.max(.65, innerHeight * Math.min(devicePixelRatio,1.55)/850)
  }
}
