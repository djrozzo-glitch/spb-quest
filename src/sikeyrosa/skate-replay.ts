import type { Skate } from './skate'

const interval = 1 / 15
const duration = 18

export function skateReplay() {
  const frames: { time: number; board: Skate }[] = []
  let time = 0
  let next = 0
  return {
    get length() { return frames.length > 1 ? frames[frames.length - 1].time - frames[0].time : 0 },
    clear() { frames.length = 0; time = 0; next = 0 },
    capture(board: Skate, delta: number) {
      time += delta
      if (time < next) return
      next = time + interval
      if (frames.length && time - frames[0].time > duration) frames.shift()
      frames.push({ time, board: { ...board, events: [] } })
    },
    sample(seconds: number) {
      if (!frames.length) return
      const at = frames[0].time + seconds
      const upper = frames.findIndex(frame => frame.time > at)
      if (upper <= 0) return frames[upper === 0 ? 0 : frames.length - 1].board
      const before = frames[upper - 1], after = frames[upper]
      const a = before.board, b = after.board, mix = (at - before.time) / (after.time - before.time)
      const interpolate = (start: number, end: number) => start + (end - start) * mix
      const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))
      return { ...(mix < .5 ? a : b), x: interpolate(a.x, b.x), z: interpolate(a.z, b.z), y: interpolate(a.y, b.y),
        yaw: a.yaw + turn * mix, speed: interpolate(a.speed, b.speed),
        airTime: a.trick === b.trick && a.air === b.air ? interpolate(a.airTime, b.airTime) : mix < .5 ? a.airTime : b.airTime }
    },
  }
}
