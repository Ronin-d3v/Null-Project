import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import trackData from '../public/data/silverstone.json'
import { PIT_LANE_SIDE, getPitLaneLayout } from './pitLane'
import { PitStopSystem } from './pitStop'
import { quaternionFromYaw } from './rapierVehicle'
import type { VehiclePose } from './rapierVehicle'
import { TrackPath } from './track'
import type { TrackData } from './track'

function makePath(): TrackPath {
  return new TrackPath(trackData as unknown as TrackData)
}

function makePose(path: TrackPath, inPitLane: boolean, speed: number): VehiclePose {
  const layout = getPitLaneLayout(path)
  const frame = path.getFrames()[layout.segments[0]]
  const offset = inPitLane ? PIT_LANE_SIDE * (path.data.width / 2 + 7) : 0
  const rotation = Math.atan2(-frame.tangentX, -frame.tangentZ)
  return {
    position: [
      frame.x + frame.normalX * offset,
      frame.y + 0.06,
      frame.z + frame.normalZ * offset,
    ],
    rotation,
    quaternion: quaternionFromYaw(rotation),
    speed,
    velocity: [0, 0, 0],
    lateralSlip: 0,
  }
}

describe('automatic pit stop', () => {
  it('starts only for a stopped car in the pit lane and completes the animation', () => {
    const path = makePath()
    const scene = new THREE.Scene()
    const system = new PitStopSystem(scene, path)
    const outside = makePose(path, false, 0)
    const pit = makePose(path, true, 0)

    system.update(1 / 60, outside)
    expect(system.active).toBe(false)
    system.update(1 / 60, makePose(path, true, 5))
    expect(system.active).toBe(false)

    system.update(1 / 60, pit)
    expect(system.active).toBe(true)
    expect(system.group.visible).toBe(true)
    let sawLift = false
    let sawWheelSwap = false
    for (let step = 0; step < 180; step += 1) {
      system.update(1 / 60, pit)
      sawLift ||= system.carLift > 0
      sawWheelSwap ||= system.wheelsHidden
    }
    expect(sawLift).toBe(true)
    expect(sawWheelSwap).toBe(true)
    expect(system.active).toBe(false)
    expect(system.group.visible).toBe(false)

    system.update(1 / 60, pit)
    expect(system.active).toBe(false)
    system.update(1 / 60, outside)
    system.update(1 / 60, pit)
    expect(system.active).toBe(true)
  })
})
