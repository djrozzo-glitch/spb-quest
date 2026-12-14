/// <reference types="vite/client" />
import * as T from 'three'
import plumeUrl from './assets/horizon-plume.webp?inline'
import courtyardSky from './assets/esenina-sky.jpg?inline'

const skies = {
  night: { top: '#395477', horizon: '#748491', mist: '#506574', clouds: '#95a3af', shade: '#61717e', sunlight: '#f5c3a7',
    ambient: '#b5d0e5', ground: '#64676d', ambientPower: 1.26, direct: .71, haze: .0026, elevation: .23, cover: .49, glow: .36, plume: '#a5b1c6', opacity: .73 },
  day: { top: '#307bb9', horizon: '#d3e2e8', mist: '#bdd3db', clouds: '#fff3e5', shade: '#8fa7bb', sunlight: '#ffe1b2',
    ambient: '#dae9ff', ground: '#938879', ambientPower: 1.77, direct: 2.69, haze: .0029, elevation: .78, cover: .54, glow: .48, plume: '#f0d7c7', opacity: .82 },
  dusk: { top: '#536f9e', horizon: '#e3b69a', mist: '#c49f93', clouds: '#ffcb9f', shade: '#7a748f', sunlight: '#ffc18f',
    ambient: '#b0c7ec', ground: '#776762', ambientPower: 1.38, direct: 1.76, haze: .00195, elevation: .13, cover: .46, glow: .81, plume: '#f1a786', opacity: .88 },
  overcast: { top: '#778a9b', horizon: '#c1ced0', mist: '#a1b4bb', clouds: '#e0e4e0', shade: '#78858f', sunlight: '#cfdae1',
    ambient: '#d5e2e7', ground: '#777975', ambientPower: 1.95, direct: .57, haze: .0023, elevation: .54, cover: .30, glow: .12, plume: '#b6bec7', opacity: .68 },
}
export type SkateSky = Exclude<keyof typeof skies, 'night'>

export function districtSky(scene: T.Scene) {
  const background = new T.Color()
  scene.background = background
  const fog = new T.FogExp2(0xffffff)
  scene.fog = fog
  const hemisphere = new T.HemisphereLight()
  const sun = new T.DirectionalLight()
  const mobile = matchMedia('(pointer: coarse)').matches
  sun.castShadow = true
  const reach = mobile ? 18 : 32
  Object.assign(sun.shadow.camera, {left:-reach,right:reach,top:reach,bottom:-reach,near:.5,far:240})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048)
  sun.shadow.bias = -.00022
  sun.shadow.normalBias = .026
  sun.shadow.radius = 1.5
  scene.add(hemisphere, sun, sun.target)

  const ready = { value: 0 }
  const summer = new T.TextureLoader().load(courtyardSky)
  summer.colorSpace = T.SRGBColorSpace
  summer.wrapS = T.RepeatWrapping
  const plumeMap = new T.TextureLoader().load(plumeUrl, () => { ready.value = 1 })
  plumeMap.colorSpace = T.SRGBColorSpace
  const plumeOrigin = new T.Vector3(3250, 360, -820)
  const lightRotation = new T.Quaternion()
  const up = new T.Vector3(0, 1, 0)
  const uniforms = {
    top: { value: new T.Color() }, horizon: { value: new T.Color() },
    clouds: { value: new T.Color() }, shade: { value: new T.Color() }, sunlight: { value: new T.Color() },
    direction: { value: new T.Vector3() },
    cover: { value: 0 }, glow: { value: 0 }, drift: { value: 0 },
    summer: { value: summer }, courtyard: { value: 0 },
    plumeMap: { value: plumeMap }, plumeColor: { value: new T.Color() }, plumeReady: ready,
    plumeDirection: { value: new T.Vector3() }, plumeRight: { value: new T.Vector3() }, plumeUp: { value: new T.Vector3() },
    plumeExtent: { value: new T.Vector2() }, plumeOpacity: { value: 0 },
  }
  const dome = new T.Mesh(new T.SphereGeometry(1100, 28, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_Position.z = gl_Position.w * .999998;
      }
    `,
    fragmentShader: `
      varying vec3 ray;
      uniform vec3 top, horizon, clouds, shade, sunlight, direction;
      uniform float cover, glow, drift;
      uniform sampler2D summer;
      uniform float courtyard;
      uniform sampler2D plumeMap;
      uniform vec3 plumeColor, plumeDirection, plumeRight, plumeUp;
      uniform vec2 plumeExtent;
      uniform float plumeReady, plumeOpacity;
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * .1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + 1.), f.x), f.y);
      }
      void main() {
        vec3 view = normalize(ray);
        float altitude = max(view.y, 0.);
        float facing = max(0., dot(direction, view));
        vec3 sky = mix(horizon, top, pow(altitude, .43));
        sky += sunlight * glow * (pow(facing, 16.) * .21 + pow(facing, 95.) * .37);
        sky += sunlight * smoothstep(.99981, .99992, facing) * glow * 3.;
        vec2 layer = view.xz / (altitude + .115) * 1.42 + vec2(drift * .009, -drift * .003) + 25.;
        float density = noise(layer) * .51 + noise(layer * 2.16) * .27
          + noise(layer * 4.92) * .14 + noise(layer * 10.27) * .08;
        float cloud = smoothstep(cover, cover + .19, density) * smoothstep(.008, .16, altitude);
        float rim = 1. - smoothstep(cover + .06, cover + .32, density - noise(layer + direction.xz * .48) * .11);
        vec3 vapour = mix(shade, clouds, .27 + .70 * rim);
        vapour = mix(vapour, horizon, .26 * (1. - smoothstep(.06, .34, altitude)));
        sky = mix(sky, vapour, cloud * .97);
        if (courtyard > 0.) {
          vec2 uv = vec2(.5 + atan(view.x, -view.z) / 6.2831853,
                         .5 + asin(clamp(view.y, -1., 1.)) / 3.14159265);
          vec3 skyPhoto = texture2D(summer, uv).rgb;
          sky = mix(sky, skyPhoto, courtyard * smoothstep(.015,.14,altitude));
        }
        float plumeDepth = dot(view, plumeDirection);
        if (plumeDepth > .87 && plumeReady > .5) {
          vec2 uv = vec2(dot(view, plumeRight), dot(view, plumeUp)) / (plumeExtent * plumeDepth) + .5;
          if (all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.)))) {
            uv.x += sin(uv.y * 19. - drift * .31) * .0019 * sin(uv.y * 3.1416);
            vec4 plume = texture2D(plumeMap, uv);
            float visibility = smoothstep(.003, .064, altitude);
            vec3 smoke = mix(mix(plume.rgb, plume.rgb * plumeColor, .63), horizon, .47 - .31 * visibility);
            float alpha = plume.a * plumeOpacity * visibility * (1. - cloud * .15);
            sky = mix(sky, smoke, alpha);
          }
        }
        gl_FragColor = vec4(sky, 1.);
        #include <colorspace_fragment>
      }
    `,
  }))
  dome.name = 'Atmosphere and moving clouds'
  dome.frustumCulled = false
  dome.renderOrder = -10
  scene.add(dome)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  let current: keyof typeof skies | undefined
  let reflectors = new Set<T.MeshStandardMaterial>()
  function updateReflections() {
    const power = current === 'night' ? .19 : current === 'dusk' ? .62 : current === 'overcast' ? .78 : 1.24
    for (const material of reflectors) {
      const glass = /^(Триплекс|Окно)/.test(material.name)
      material.envMapIntensity = power * (glass ? 2.45 : 1)
    }
  }
  return {
    setReflectors(materials: Set<T.MeshStandardMaterial>) {
      reflectors = materials
      updateReflections()
    },
    set(key: keyof typeof skies) {
      if (current === key) return
      current = key
      updateReflections()
      const preset = skies[key]
      for (const color of ['top', 'horizon', 'clouds', 'shade', 'sunlight'] as const) uniforms[color].value.set(preset[color])
      uniforms.cover.value = preset.cover
      uniforms.glow.value = preset.glow
      uniforms.plumeColor.value.set(preset.plume)
      uniforms.plumeOpacity.value = preset.opacity
      sun.position.set(-.48, preset.elevation, .76).normalize().multiplyScalar(110)
      sun.shadow.intensity = key === 'day' ? .92 : key === 'dusk' ? .71 : .46
      uniforms.direction.value.copy(sun.position).normalize()
      hemisphere.color.set(preset.ambient)
      hemisphere.groundColor.set(preset.ground)
      hemisphere.intensity = preset.ambientPower
      sun.color.set(preset.sunlight)
      sun.intensity = preset.direct
      fog.color.set(preset.mist)
      fog.density = preset.haze
      background.set(preset.horizon)
    },
    update(camera: T.Camera, seconds: number) {
      // Anchor the shadow camera to light-space texels while skating.
      const unit=reach*2/sun.shadow.mapSize.x
      const center=sun.target.position.copy(camera.position)
      center.applyQuaternion(lightRotation.copy(sun.shadow.camera.quaternion).invert())
      center.divideScalar(unit).round().multiplyScalar(unit).applyQuaternion(sun.shadow.camera.quaternion)
      sun.position.copy(center).addScaledVector(uniforms.direction.value,110)
      dome.position.copy(camera.position)
      const {x,z} = camera.position
      const local = current === 'day' && summer.image
        ? 1 - T.MathUtils.smoothstep(Math.hypot(x-573,z+103),72,162) : 0
      uniforms.courtyard.value = local * .89
      if (current === 'day') {
        hemisphere.intensity = skies.day.ambientPower - local * .38
        sun.intensity = skies.day.direct + local * .27
      }
      uniforms.drift.value = reducedMotion ? 0 : seconds
      const bearing = uniforms.plumeDirection.value.copy(plumeOrigin).sub(camera.position)
      const distance = Math.max(1, bearing.length())
      bearing.divideScalar(distance)
      uniforms.plumeRight.value.crossVectors(bearing, up).normalize()
      uniforms.plumeUp.value.crossVectors(uniforms.plumeRight.value, bearing)
      uniforms.plumeExtent.value.set(780 / distance, 770 / distance)
    },
  }
}
