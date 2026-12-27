import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { CollisionWorld, circleIntersectsBox } from './collision'

function makeTrack(): THREE.Group {
  const track = new THREE.Group()
  const geometry = new THREE.PlaneGeometry(20, 20)
  geometry.rotateX(-Math.PI / 2)
  const surface = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial())
  surface.name = '007-track-surface-tile-straight-tarmac'
  track.add(surface)
  return track
}

describe('collision geometry', () => {
  it('detects a car circle touching an obstacle box', () => {
    const box = { minX: 2, maxX: 4, minZ: -1, maxZ: 1 }
    expect(circleIntersectsBox(1, 0, 1, box)).toBe(true)
    expect(circleIntersectsBox(0.9, 0, 1, box)).toBe(false)
  })

  it('accepts track surface and rejects positions outside it', () => {
    const world = new CollisionWorld(makeTrack())
    expect(world.isPositionValid([0, 1, 0])).toBe(true)
    expect(world.isPositionValid([30, 1, 30])).toBe(false)
  })

  it('rejects a position inside a track barrier', () => {
    const track = makeTrack()
    const barrier = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.MeshBasicMaterial()
    )
    barrier.name = 'tyre-wall-barrier-section-charcoal'
    barrier.position.set(3, 1, 0)
    track.add(barrier)
    const world = new CollisionWorld(track)

    expect(world.isPositionValid([3, 1, 0])).toBe(false)
    expect(world.isPositionValid([0, 1, 0])).toBe(true)
  })
})
