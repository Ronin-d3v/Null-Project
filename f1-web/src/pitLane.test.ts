import { describe, expect, it } from 'vitest'
import trackData from '../public/data/silverstone.json'
import { getPitLaneLayout } from './pitLane'
import { TrackPath } from './track'
import type { TrackData } from './track'

const path = new TrackPath(trackData as unknown as TrackData)

describe('pit lane layout', () => {
  it('follows the straight around the start line', () => {
    const layout = getPitLaneLayout(path)
    const frames = path.getFrames()
    const start = frames[0]

    expect(layout.segments).toContain(0)
    expect(layout.segments).not.toContain(4)
    for (const index of layout.segments) {
      const frame = frames[index]
      const tangentDot =
        start.tangentX * frame.tangentX + start.tangentZ * frame.tangentZ
      expect(tangentDot).toBeGreaterThanOrEqual(0.985)
    }
  })

  it('keeps the pit wall between the entry and exit openings', () => {
    const layout = getPitLaneLayout(path)
    expect(layout.entrySegments).toEqual([
      layout.segments[0],
      layout.segments[layout.segments.length - 1],
    ])
    expect(layout.wallSegments).toEqual(layout.segments.slice(1, -1))
    for (const opening of layout.entrySegments) {
      expect(layout.wallSegments).not.toContain(opening)
    }
  })
})
