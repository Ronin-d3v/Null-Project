import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { RapierVehicle } from './rapierVehicle'
import { TrackPath } from './track'
import type { VehiclePose } from './rapierVehicle'

async function createFlatVehicle(): Promise<RapierVehicle> {
  const path = new TrackPath({
    name: 'Handling regression circuit',
    width: 20,
    length: 100,
    points: [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]],
  })
  const scene = new THREE.Group()
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(10000, 10000),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  )
  road.name = 'road/asphalt'
  road.rotation.x = -Math.PI / 2
  scene.add(road)
  const vehicle = await RapierVehicle.createFromScene(path, scene)
  vehicle.reset(path.getStartPose())
  return vehicle
}

async function accelerate(vehicle: RapierVehicle, targetSpeed: number): Promise<void> {
  for (let step = 0; step < 1200 && vehicle.getPose().speed < targetSpeed; step += 1) {
    vehicle.update({ steering: 0, throttle: 1, brake: 0 }, 1 / 60)
  }
}

function normalizeAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

function upY(pose: VehiclePose): number {
  const q = pose.quaternion
  return 1 - 2 * (q.x * q.x + q.z * q.z)
}

function averageNormalLoad(vehicle: RapierVehicle): number {
  const wheels = vehicle.getWheelStates()
  return wheels.reduce((sum, wheel) => sum + wheel.normalLoad, 0) / wheels.length
}

describe('vehicle handling regressions', () => {
  it('increases wheel load with speed-dependent downforce', async () => {
    const vehicle = await createFlatVehicle()
    for (let step = 0; step < 60; step += 1) {
      vehicle.update({ steering: 0, throttle: 0, brake: 0 }, 1 / 60)
    }
    const restLoad = averageNormalLoad(vehicle)
    await accelerate(vehicle, 50)
    const fastLoad = averageNormalLoad(vehicle)
    expect(fastLoad).toBeGreaterThan(restLoad * 1.15)
  })

  it('turns predictably in both directions at speed', async () => {
    for (const steering of [-0.5, 0.5]) {
      const vehicle = await createFlatVehicle()
      await accelerate(vehicle, 50)
      const start = vehicle.getPose()
      let maxSlip = 0
      let minUpY = 1
      for (let step = 0; step < 90; step += 1) {
        vehicle.update({ steering, throttle: 0.25, brake: 0 }, 1 / 60)
        const pose = vehicle.getPose()
        maxSlip = Math.max(maxSlip, pose.lateralSlip)
        minUpY = Math.min(minUpY, upY(pose))
      }
      const endPose = vehicle.getPose()
      const yawDelta = normalizeAngle(endPose.rotation - start.rotation)
      expect(endPose.speed).toBeGreaterThan(40)
      expect(Math.sign(yawDelta)).toBe(Math.sign(steering))
      expect(Math.abs(yawDelta)).toBeGreaterThan(0.7)
      expect(maxSlip).toBeLessThan(0.2)
      expect(minUpY).toBeGreaterThan(0.95)
    }
  })

  it('keeps the rear wheels planted during hard braking', async () => {
    const vehicle = await createFlatVehicle()
    await accelerate(vehicle, 45)
    const initialY = vehicle.getPose().position[1]
    let maxY = initialY
    let minUpY = 1
    let brakingSteps = 0
    let rearContactSteps = 0
    while (brakingSteps < 180 && vehicle.getPose().speed > 1) {
      vehicle.update({ steering: 0, throttle: 0, brake: 1 }, 1 / 60)
      brakingSteps += 1
      const pose = vehicle.getPose()
      const wheels = vehicle.getWheelStates()
      maxY = Math.max(maxY, pose.position[1])
      minUpY = Math.min(minUpY, upY(pose))
      if (wheels[2].contact && wheels[3].contact) rearContactSteps += 1
    }
    expect(brakingSteps).toBeGreaterThan(30)
    expect(maxY - initialY).toBeLessThan(0.08)
    expect(minUpY).toBeGreaterThan(0.95)
    expect(rearContactSteps).toBeGreaterThan(brakingSteps * 0.9)
  })

  it('holds the car during a pit stop without engaging reverse', async () => {
    const vehicle = await createFlatVehicle()
    vehicle.setExternalHold(true)
    for (let step = 0; step < 120; step += 1) {
      vehicle.update({ steering: 0, throttle: 1, brake: 1 }, 1 / 60)
    }
    expect(vehicle.getPose().speed).toBeGreaterThan(-0.2)
    vehicle.setExternalHold(false)
  })

  it('engages reverse after a stopped brake hold and cancels it on throttle', async () => {
    const vehicle = await createFlatVehicle()
    for (let step = 0; step < 30; step += 1) {
      vehicle.update({ steering: 0, throttle: 0, brake: 1 }, 1 / 60)
    }
    expect(vehicle.getPose().speed).toBeGreaterThan(-0.2)

    for (let step = 0; step < 90; step += 1) {
      vehicle.update({ steering: 0, throttle: 0, brake: 1 }, 1 / 60)
    }
    const reverseSpeed = vehicle.getPose().speed
    expect(reverseSpeed).toBeLessThan(-1)

    for (let step = 0; step < 90; step += 1) {
      vehicle.update({ steering: 0, throttle: 1, brake: 0 }, 1 / 60)
    }
    expect(vehicle.getPose().speed).toBeGreaterThan(1)
  })
})
