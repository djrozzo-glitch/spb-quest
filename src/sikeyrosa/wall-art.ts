/// <reference types="vite/client" />
import * as T from 'three'
import { canvasTexture, randomSeed } from '../facade'
import muralsUrl from './assets/courtyard-murals.webp?inline'

const tags = [
  'M12 95 Q28 70 51 24 M20 77 Q50 58 68 35 Q66 59 51 69 L76 95 M88 86 L109 29 Q155 28 130 53 L104 64 M128 79 Q169 53 162 89 Q143 113 128 79 M168 97 L187 40 L214 38 M19 110 Q111 97 224 98',
  'M14 78 Q68 16 81 48 Q74 81 32 91 Q52 41 82 35 M83 88 L100 42 Q125 26 119 58 L95 73 M131 81 Q151 26 179 41 Q193 65 159 88 Q137 94 131 81 M181 76 L213 35 L201 86 M25 108 L217 96',
  'M18 45 Q60 11 83 36 Q92 65 49 81 L29 102 Q76 94 82 95 M94 80 Q106 25 139 33 Q155 62 130 84 Q102 104 94 80 M155 84 L175 39 Q214 26 201 46 Q197 68 171 72 L210 92 M42 117 Q124 104 215 107',
  'M12 87 L45 31 L39 83 L78 36 L66 88 M79 80 Q93 32 130 35 L116 85 L85 84 M136 89 L159 27 L152 77 L189 28 L176 89 M190 87 L216 36 M216 23 L220 15 M24 110 Q111 90 224 103',
  'M27 92 Q52 39 61 24 M20 48 L80 35 M68 89 L92 38 Q119 23 128 50 Q114 68 85 71 L118 92 M128 93 L153 42 L162 92 M137 74 L164 69 M170 84 Q188 28 224 40 Q218 69 190 96 L211 103 M17 112 Q105 95 219 107',
  'M14 58 Q42 28 70 41 Q78 55 38 70 Q20 75 29 92 Q53 107 84 80 M83 90 L109 34 M112 23 L125 15 M117 86 L143 39 L142 77 L173 33 L172 80 Q188 51 216 42 M190 83 Q189 56 220 49 M28 108 L221 101',
]
const inks = ['#493f68', '#a65335', '#24414b', '#a44464', '#47564b', '#333d43']

const musicTags = [
  ['LINKIN PARK', 'I tried so hard'],
  ['LIMP BIZKIT', 'Keep rollin’'],
  ['KORN', 'Here to stay'],
  ['SYSTEM OF A DOWN', 'Wake up'],
  ['RAMMSTEIN', 'Ich will'],
  ['THE PRODIGY', 'Omen'],
  ['GORILLAZ', 'Feel good'],
  ['THE WHITE STRIPES', 'Seven Nation Army'],
  ['GREEN DAY', 'American Idiot'],
  ['THE KILLERS', 'Somebody told me'],
  ['EVANESCENCE', 'Bring me to life'],
  ['MUSE', 'Time is running out'],
  ['PLACEBO', 'Every you every me'],
  ['DEFTONES', 'Change'],
  ['BLINK-182', 'All the small things'],
  ['MY CHEMICAL ROMANCE', 'I’m not okay'],
  ['ЗЕМФИРА', 'Искала'],
  ['МУМИЙ ТРОЛЛЬ', 'Невеста?'],
  ['СПЛИН', 'Моё сердце'],
  ['БИ-2', 'Полковнику никто не пишет'],
  ['t.A.T.u.', 'Я сошла с ума'],
  ['ДЕЛЬФИН', 'Весна'],
  ['АГАТА КРИСТИ', 'Секрет'],
  ['THE OFFSPRING', 'Want you bad'],
]
const sprays = [
  ['#ce7950','#382c42','#e2b190'], ['#98b698','#263f3e','#d1ddad'], ['#b2a1c9','#45374b','#d9c7d4'],
  ['#d7c474','#483f39','#efe0ac'], ['#9bbabf','#2b3c52','#d8e2d4'], ['#c97e92','#583442','#eec7aa'],
]

function musicAtlas() {
  const width = 384, height = 206
  return canvasTexture(width*6,height*4,ctx => {
    const grit = randomSeed(79831)
    for (const [index,[artist,hook]] of musicTags.entries()) {
      ctx.save()
      ctx.translate(index%6*width,Math.floor(index/6)*height)
      const [color, edge, light] = sprays[index % sprays.length]
      ctx.translate(width/2,104)
      ctx.rotate(((index*47)%15-8)*.010)
      ctx.globalAlpha=.44
      const burst=ctx.createRadialGradient(-12,-19,8,-12,-19,169)
      burst.addColorStop(0,edge)
      burst.addColorStop(.70,edge+'75')
      burst.addColorStop(1,edge+'00')
      ctx.fillStyle=burst
      ctx.fillRect(-174,-77,348,143)
      ctx.globalAlpha=1
      ctx.font = `italic 900 ${artist.length>13?47:66}px ${index%3===0?'Impact':index%3===1?'Arial Black':'Arial'}, sans-serif`
      ctx.textAlign='center'
      ctx.textBaseline='middle'
      ctx.lineJoin='round'
      const letters = Array.from(artist, char=>({char,width:ctx.measureText(char).width}))
      const span = letters.reduce((total,letter)=>total+letter.width,0)
      let pen=-span/2
      ctx.save()
      ctx.scale(Math.min(1,334/span),1)
      for (const [letter,{char,width}] of letters.entries()) {
        ctx.save()
        ctx.translate(pen+width*.50,-25+Math.sin(index*.75+letter*1.93)*4.9)
        ctx.rotate(Math.sin(index*1.1+letter*1.87)*.114)
        ctx.strokeStyle=edge
        ctx.lineWidth=7.6
        ctx.strokeText(char,1,2)
        ctx.fillStyle=color
        ctx.fillText(char,0,0)
        ctx.strokeStyle=light
        ctx.lineWidth=1.1
        ctx.strokeText(char,0,-1)
        ctx.restore()
        pen+=width
      }
      ctx.restore()
      ctx.font = `italic 800 ${hook.length>21?29:38}px Arial, sans-serif`
      ctx.lineWidth=5
      ctx.strokeStyle=edge
      ctx.strokeText(hook,1,39,324)
      ctx.fillStyle=light
      ctx.fillText(hook,0,38,324)
      ctx.strokeStyle=color
      ctx.lineWidth=3.5
      ctx.beginPath(); ctx.moveTo(-145,62); ctx.quadraticCurveTo(-26,73,137,56); ctx.stroke()
      for (let i=0;i<42;i++) {
        const x=grit()*349-174, y=grit()*117-56
        ctx.fillStyle=i%3?color:edge
        ctx.globalAlpha=.16+grit()*.32
        ctx.fillRect(x,y,1+grit()*3.2,1+grit()*2.2)
      }
      for (let i=0;i<4;i++) {
        const x=grit()*220-110
        ctx.fillStyle=color
        ctx.fillRect(x,-5,1.3,4+grit()*15)
      }
      ctx.restore()
    }
    ctx.globalCompositeOperation='destination-out'
    for (let i=0;i<27000;i++) {
      ctx.fillStyle=grit()>.88?'#000a':'#0003'
      ctx.fillRect(grit()*width*6,grit()*height*4,.7+grit()*2.6,.6+grit()*1.7)
    }
  })
}

const swatch = (index: number) => ({ u: (index % 3 + .008) / 3, v: (1 - Math.floor(index / 3) + .008) / 2, w: .984 / 3, h: .984 / 2 })

export function wallArt() {
  const muralMap = canvasTexture(1200, 800, () => undefined)
  const source = new Image()
  source.onload = () => {
    const canvas = muralMap.image as HTMLCanvasElement
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const { data } = image
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
      const i = (y * canvas.width + x) * 4
      const r = data[i], g = data[i + 1], b = data[i + 2]
      const tint = Math.hypot((r - g) - 11, (g - b) - 10)
      const luminosity = .30 * r + .59 * g + .11 * b
      const paint = Math.max(T.MathUtils.smoothstep(tint, 8, 41), .58 * (1 - T.MathUtils.smoothstep(luminosity, 70, 141)))
      const u = x % 400, v = y % 400
      const feather = T.MathUtils.smoothstep(Math.min(u, 399 - u, v, 399 - v), 3, 31)
      data[i + 3] = 255 * feather * Math.max(paint * .96, .13)
      const light = 1.08 + paint * .09
      data[i] = Math.min(255, r * light)
      data[i + 1] = Math.min(255, g * light)
      data[i + 2] = Math.min(255, b * light)
    }
    ctx.putImageData(image, 0, 0)
    muralMap.needsUpdate = true
  }
  source.src = muralsUrl

  const tagMap = canvasTexture(768, 384, ctx => {
    for (const [index, path] of tags.entries()) {
      ctx.save()
      ctx.translate(index % 3 * 256 + 8, Math.floor(index / 3) * 192 + 25)
      ctx.scale(1, 1.19)
      ctx.lineWidth = index % 2 ? 5.2 : 7
      ctx.lineJoin = ctx.lineCap = 'round'
      ctx.strokeStyle = inks[index]
      ctx.shadowColor = inks[index] + '66'
      ctx.shadowBlur = 4.5
      ctx.stroke(new Path2D(path))
      ctx.restore()
    }
    ctx.globalCompositeOperation = 'destination-out'
    const grit = randomSeed(48037)
    for (let i = 0; i < 25000; i++) {
      ctx.fillStyle = grit() > .83 ? '#000a' : '#0003'
      ctx.fillRect(grit() * 768, grit() * 384, .6 + grit() * 2.2, .5 + grit() * 1.2)
    }
  })

  const artMaterial = (map: T.Texture, name: string) => {
    const material = new T.MeshStandardMaterial({ map, roughness: .97, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1 })
    material.name = name
    return material
  }
  const murals = artMaterial(muralMap, 'Courtyard mural paint')
  const handstyles = artMaterial(tagMap, 'Handstyle and marker tags')
  const music = artMaterial(musicAtlas(), 'MTV-era artist tags')
  return {
    music(index: number) {
      index = index % musicTags.length
      return { material: music, u:(index%6+.008)/6, v:(3-Math.floor(index/6)+.008)/4, w:.984/6, h:.984/4 }
    },
    mural(index: number) { return { material: murals, ...swatch(index % 6) } },
    tag(index: number) { return { material: handstyles, ...swatch(index % 6) } },
  }
}
