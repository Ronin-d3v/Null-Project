import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { addEnvironment, buildPitLane } from './environment'
import type { EnvironmentModels } from './environment'
import { getPitLaneLayout } from './pitLane'
import { TrackPath } from './track'
import type { TrackData } from './track'

function makePath(): TrackPath {
  const points = Array.from({ length: 40 }, (_, index): [number, number] => {
    const angle = (index / 40) * Math.PI * 2
    return [Math.cos(angle) * 100, Math.sin(angle) * 100]
  })
  const data: TrackData = {
    name: 'Environment test circuit',
    width: 12,
    length: 628,
    points,
  }
  return new TrackPath(data)
}

function makeModel(): THREE.Group {
  const model = new THREE.Group()
  model.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial()))
  return model
}

function makeModels(): EnvironmentModels {
  return {
    pitGarages: makeModel(),
    grandstand: makeModel(),
    controlTower: makeModel(),
    gravelCorner: makeModel(),
  }
}

describe('environment', () => {
  it('builds the pit lane only along its selected track segments', () => {
    const path = makePath()
    const layout = getPitLaneLayout(path)
    const pitLane = buildPitLane(path)
    expect(pitLane.children).toHaveLength(3)
    expect(layout.segments.length).toBeGreaterThan(2)
    expect(layout.wallSegments).toEqual(layout.segments.slice(1, -1))
    const road = pitLane.children[0] as THREE.Mesh
    expect(road.geometry.getAttribute('position').count).toBe(layout.segments.length * 4)
  })

  it('clones and places each environment model relative to the track', () => {
    const scene = new THREE.Scene()
    const path = makePath()
    const models = makeModels()
    const placements = addEnvironment(scene, path, models)
    const frames = path.getFrames()
    const expected = [
      { frame: 133 % frames.length, offset: 32 },
      { frame: 132 % frames.length, offset: 26 },
      { frame: 0, offset: 41 },
      { frame: 54 % frames.length, offset: 51 },
    ]

    expect(placements).toHaveLength(4)
    expect(scene.children).toHaveLength(5)
    placements.forEach((placement, index) => {
      const frame = frames[expected[index].frame]
      expect(placement.position.y).toBeCloseTo(0.05)
      expect(
        Math.hypot(placement.position.x - frame.x, placement.position.z - frame.z)
      ).toBeCloseTo(expected[index].offset)
    })
    expect(placements[0]).not.toBe(models.pitGarages)
    expect(placements[1]).not.toBe(models.grandstand)
  })

  it('turns the pit buildings and grandstand toward the track', () => {
    const path = makePath()
    const placements = addEnvironment(new THREE.Scene(), path, makeModels())
    const frames = path.getFrames()
    const expected = [
      { frame: 133 % frames.length, side: 1, front: 1 as const },
      { frame: 132 % frames.length, side: -1, front: -1 as const },
      { frame: 0, side: 1, front: 1 as const },
    ]

    expected.forEach((item, index) => {
      const frame = frames[item.frame]
      const towardX = -item.side * frame.normalX
      const towardZ = -item.side * frame.normalZ
      const frontX = item.front * Math.sin(placements[index].rotation.y)
      const frontZ = item.front * Math.cos(placements[index].rotation.y)
      expect(frontX * towardX + frontZ * towardZ).toBeCloseTo(1)
    })
  })
})
