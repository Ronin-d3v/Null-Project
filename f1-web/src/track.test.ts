import { describe, expect, it } from 'vitest'
import { TrackPath, buildTrack } from './track'
import type { TrackData } from './track'

const square: TrackData = {
  name: 'Test circuit',
  width: 4,
  length: 40,
  points: [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
    [0, 0],
  ],
}

describe('track path', () => {
  it('starts aligned with the first tangent', () => {
    const path = new TrackPath(square)
    expect(path.getStartPose().rotation).toBeCloseTo(-Math.PI / 2)
  })

  it('projects a position onto the centerline', () => {
    const path = new TrackPath(square)
    const projection = path.project([5, 0.2, 1])
    expect(projection.lateral).toBeCloseTo(1)
    expect(projection.distance).toBeCloseTo(1)
  })

  it('returns a inward wall normal and penetration', () => {
    const path = new TrackPath(square)
    const collision = path.getCollision([5, 0.2, 3], 1)
    expect(collision).not.toBeNull()
    expect(collision?.normalZ).toBeCloseTo(-1)
    expect(collision?.penetration).toBeCloseTo(0.9)
  })

  it('allows the car inside the drivable width', () => {
    const path = new TrackPath(square)
    expect(path.getCollision([5, 0.2, 2], 1)).toBeNull()
  })

  it('tracks progress around the closed circuit', () => {
    const path = new TrackPath(square)
    const projection = path.project([5, 0.2, 0])
    expect(path.getTotalLength()).toBe(40)
    expect(projection.segmentIndex).toBe(0)
    expect(projection.progress).toBeCloseTo(5)
  })

  it('builds renderable track geometry', () => {
    const group = buildTrack(new TrackPath(square))
    expect(group.children.length).toBeGreaterThan(0)
    const road = group.children[0] as import('three').Mesh
    expect(road.geometry.getAttribute('position').count).toBeGreaterThan(0)
  })

  it('preserves elevation for start poses and generated geometry', () => {
    const path = new TrackPath({
      ...square,
      elevationMetres: [2, 3, 4, 5, 2],
    })
    expect(path.getStartPose().position[1]).toBeCloseTo(2.06)
    expect(path.getFrames()[1].y).toBe(3)
    const road = buildTrack(path).children[0] as import('three').Mesh
    const positions = road.geometry.getAttribute('position')
    let maximumY = Number.NEGATIVE_INFINITY
    for (let index = 0; index < positions.count; index += 1) {
      maximumY = Math.max(maximumY, positions.getY(index))
    }
    expect(maximumY).toBeGreaterThan(5)
  })
})
