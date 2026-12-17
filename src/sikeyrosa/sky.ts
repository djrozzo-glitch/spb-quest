/// <reference types="vite/client" />
import * as T from 'three'
import { fireworks } from './fireworks'
import courtyardSky from './assets/esenina-sky.jpg?inline'

const skies = {
  evening: { top: '#101337', horizon: '#df8890', mist: '#69638d', clouds: '#876390', shade: '#35315a', sunlight: '#ffac90',
    ambient: '#9aaee6', ground: '#78709b', ambientPower: 1.33, direct: .7, haze: .0031, elevation: .24, cover: .45, glow: .23 },
  day: { top: '#307bb9', horizon: '#d3e2e8', mist: '#bdd3db', clouds: '#fff3e5', shade: '#8fa7bb', sunlight: '#ffe1b2',
    ambient: '#dae9ff', ground: '#938879', ambientPower: 1.77, direct: 2.69, haze: .0029, elevation: .78, cover: .54, glow: .48 },
  dusk: { top: '#536f9e', horizon: '#e3b69a', mist: '#c49f93', clouds: '#ffcb9f', shade: '#7a748f', sunlight: '#ffc18f',
    ambient: '#b0c7ec', ground: '#776762', ambientPower: 1.38, direct: 1.76, haze: .00195, elevation: .13, cover: .46, glow: .81 },
  overcast: { top: '#778a9b', horizon: '#c1ced0', mist: '#a1b4bb', clouds: '#e0e4e0', shade: '#78858f', sunlight: '#cfdae1',
    ambient: '#d5e2e7', ground: '#777975', ambientPower: 1.95, direct: .57, haze: .0023, elevation: .54, cover: .30, glow: .12 },
}
export type SkateSky = keyof typeof skies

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
  // Two hooded fixtures from the Blender skate park. No per-light shadow maps.
  const courtLights = [[557.27,-83.8],[584.7,-99.44]].map(([x,z])=>{
    const light = new T.SpotLight(0xffe3c9, 0, 31, .87, .65)
    light.position.set(x,7.85,z)
    light.target.position.set(x,0,-92)
    scene.add(light,light.target)
    return light
  })

  const bursts = fireworks(scene, mobile)
  const windows = { value: 0 }
  const summer = new T.TextureLoader().load(courtyardSky)
  summer.colorSpace = T.SRGBColorSpace
  summer.wrapS = T.RepeatWrapping
  const lightRotation = new T.Quaternion()
  const uniforms = {
    top: { value: new T.Color() }, horizon: { value: new T.Color() },
    clouds: { value: new T.Color() }, shade: { value: new T.Color() }, sunlight: { value: new T.Color() },
    direction: { value: new T.Vector3() },
    cover: { value: 0 }, glow: { value: 0 }, drift: { value: 0 },
    summer: { value: summer }, courtyard: { value: 0 },
    evening: { value: 0 },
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
      uniform float evening;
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
        if (evening > .5) {
          float dusk = exp(-altitude*9.);
          vec3 high = mix(vec3(.085,.096,.305), top, smoothstep(.08,.51,altitude));
          sky = mix(high, horizon, dusk);
          sky += sunlight * dusk * (.08 + .52 * pow(facing, 5.));
          sky = mix(sky, mix(shade, clouds, rim*dusk*1.8), cloud*.78);
          vec2 stars = view.xz * (260./(view.y+1.15));
          float st = hash(floor(stars));
          sky += step(.994,st) * smoothstep(.08,.43,altitude)
            * (1.-cloud) * exp(-42.*dot(fract(stars)-.5,fract(stars)-.5)) * .65;
        }
        if (courtyard > 0.) {
          vec2 uv = vec2(.5 + atan(view.x, -view.z) / 6.2831853,
                         .5 + asin(clamp(view.y, -1., 1.)) / 3.14159265);
          vec3 skyPhoto = texture2D(summer, uv).rgb;
          sky = mix(sky, skyPhoto, courtyard * smoothstep(.015,.14,altitude));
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
    const power = current === 'evening' ? .16 : current === 'dusk' ? .62 : current === 'overcast' ? .78 : 1.24
    for (const material of reflectors) {
      const glass = /^(Триплекс|Окно)/.test(material.name)
      if (material.name === 'Окно • 656563' || material.name === 'Окно • 8b918e') {
        material.emissive.set(material.name.endsWith('656563') ? '#ffad57' : '#ffe4ba')
        material.emissiveIntensity = windows.value * (material.name.endsWith('656563') ? .8 : .39)
      }
      material.envMapIntensity = power * (glass ? 2.45 : 1)
    }
  }
  return {
    windows,
    setReflectors(materials: Set<T.MeshStandardMaterial>) {
      reflectors = materials
      updateReflections()
    },
    set(key: keyof typeof skies) {
      if (current === key) return
      current = key
      uniforms.evening.value = key === 'evening' ? 1 : 0
      windows.value = key === 'dusk' ? .29 : uniforms.evening.value
      for (const light of courtLights) light.intensity = 158 * windows.value
      updateReflections()
      const preset = skies[key]
      for (const color of ['top', 'horizon', 'clouds', 'shade', 'sunlight'] as const) uniforms[color].value.set(preset[color])
      uniforms.cover.value = preset.cover
      uniforms.glow.value = preset.glow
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
      bursts(camera, seconds, !reducedMotion && (current === 'evening' || current === 'dusk'))
    },
  }
}
