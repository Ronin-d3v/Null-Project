import type { TrackPath } from './track'

export const PIT_LANE_SIDE = 1
const STRAIGHT_TANGENT_DOT = 0.985

export interface PitLaneLayout {
  segments: readonly number[]
  wallSegments: readonly number[]
  entrySegments: readonly number[]
}

export function getPitLaneLayout(path: TrackPath): PitLaneLayout {
  const frames = path.getFrames()
  const start = frames[0]
  const isStraight = (index: number): boolean =>
    start.tangentX * frames[index].tangentX + start.tangentZ * frames[index].tangentZ >=
    STRAIGHT_TANGENT_DOT
  const forward: number[] = []
  const backward: number[] = []
  const maxSegments = Math.max(1, Math.floor(frames.length / 2))

  for (let index = 0; index < maxSegments && isStraight(index); index += 1) {
    forward.push(index)
  }
  for (let index = frames.length - 1; index > 0 && backward.length < maxSegments; index -= 1) {
    if (!isStraight(index)) break
    backward.push(index)
  }

  const segments = [...backward.reverse(), ...forward]
  const wallSegments = segments.length > 2 ? segments.slice(1, -1) : []
  const entrySegments = segments.length > 0 ? [segments[0], segments[segments.length - 1]] : []
  return { segments, wallSegments, entrySegments }
}
