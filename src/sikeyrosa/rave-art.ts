import tiles from './assets/spray.json'

// Keep the recognisable shapes intact. A small emblem gets a whole pier,
// long tags can fill a low wall. We never stretch a logo into a rectangle.
export function fitPaint(id: number, width: number, height: number) {
  const tile = tiles[id]
  const scale = Math.min(width / tile.w, height / tile.h)
  return {
    id, width: tile.w * scale, height: tile.h * scale,
    u: tile.x / 2048, v: 1 - (tile.y + tile.h) / 1536,
    w: tile.w / 2048, h: tile.h / 1536,
  }
}

export function paintRun(seed: number) {
  // A run is one continuous facade. Exclude the last two artists so even
  // different colourways of one logo don't end up shoulder to shoulder.
  const recent: string[] = []
  return (width: number, height: number, preferred?: number) => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
    const ratio = width / height
    const choices = tiles.map((_,id) => id).filter(id => {
      const t = tiles[id]
      return !recent.includes(t.name) && (ratio > 2.4 ? t.w / t.h > 1.8 : ratio > 1.05 || t.w / t.h < 1.7)
    })
    const id = preferred ?? choices[Math.floor(choices.length * seed / 4294967296)]
    recent.unshift(tiles[id].name)
    recent.length = Math.min(2, recent.length)
    return fitPaint(id,width,height)
  }
}
