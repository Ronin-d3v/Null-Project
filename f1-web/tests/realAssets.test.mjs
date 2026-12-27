import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createCarVisual } from '../src/carVisual.ts'
import { createRacelineTrack } from '../src/racelineTrack.ts'
import { RapierVehicle } from '../src/rapierVehicle.ts'

globalThis.self = globalThis
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} })

async function loadGlb(relativePath) {
  const file = readFileSync(new URL(relativePath, import.meta.url))
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, '')
}

function readJson(relativePath) {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), 'utf8'))
}

it('loads the real SF-25 and creates working visual controls', async () => {
  const { scene } = await loadGlb('../public/models/f1-sf25.glb')
  const visual = createCarVisual(scene)

  expect(visual.wheels).toHaveLength(4)
  const pivot = visual.root.getObjectByName('steering-wheel-pivot')
  expect(pivot).not.toBeNull()
  expect(pivot.getObjectByName('DISPLAY_DATA_273_397')).toBeDefined()
  expect(pivot.getObjectByName('Object_561')).toBeDefined()
  visual.update(0.5, 20, 1 / 60)
  expect(pivot.rotation.z).not.toBe(0)
  expect(visual.getRearWheelPositions()).toHaveLength(2)
  const cockpit = visual.getCockpitPosition()
  expect(cockpit.every(Number.isFinite)).toBe(true)
  expect(cockpit[1]).toBeGreaterThan(pivot.position.y + 0.2)
}, 30_000)

it('drives on the real Raceline Silverstone collision scene', async () => {
  const data = readJson('../public/data/raceline-silverstone.json')
  const path = createRacelineTrack(data)
  const { scene } = await loadGlb('../public/models/silverstone-raceline.glb')
  const vehicle = await RapierVehicle.createFromScene(path, scene)
  vehicle.reset(path.getStartPose())

  for (let index = 0; index < 120; index += 1) {
    vehicle.update({ steering: 0, throttle: 1, brake: 0 }, 1 / 60)
  }

  const pose = vehicle.getPose()
  expect(pose.position.every(Number.isFinite)).toBe(true)
  expect(pose.position[1]).toBeGreaterThan(0)
  expect(pose.speed).toBeGreaterThan(1)
  const quaternion = pose.quaternion
  const upY = 1 - 2 * (quaternion.x * quaternion.x + quaternion.z * quaternion.z)
  expect(upY).toBeGreaterThan(0.5)
}, 30_000)

it('keeps the real Silverstone car stable through a controlled lap segment', async () => {
  const data = readJson('../public/data/raceline-silverstone.json')
  const path = createRacelineTrack(data)
  const { scene } = await loadGlb('../public/models/silverstone-raceline.glb')
  const vehicle = await RapierVehicle.createFromScene(path, scene)
  const frames = path.getFrames()
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
  const normalize = (value) => Math.atan2(Math.sin(value), Math.cos(value))
  vehicle.reset(path.getStartPose())

  let nearest = 0
  let previousYaw = vehicle.getPose().rotation
  let maxSlip = 0
  let maxYawRate = 0
  let minUpY = 1
  let offTrackSteps = 0
  for (let step = 0; step < 1800; step += 1) {
    const pose = vehicle.getPose()
    let best = nearest
    let bestDistance = Infinity
    for (let offset = -30; offset <= 30; offset += 1) {
      const index = (nearest + offset + frames.length) % frames.length
      const frame = frames[index]
      const distance = (frame.x - pose.position[0]) ** 2 + (frame.z - pose.position[2]) ** 2
      if (distance < bestDistance) {
        bestDistance = distance
        best = index
      }
    }
    nearest = best
    const target = frames[(nearest + 8) % frames.length]
    const desired = Math.atan2(
      -(target.x - pose.position[0]),
      -(target.z - pose.position[2])
    )
    const error = normalize(desired - pose.rotation)
    const measuredYawRate = step === 0 ? 0 : normalize(pose.rotation - previousYaw) * 60
    previousYaw = pose.rotation
    const steering = clamp(error * 2.2 - measuredYawRate * 0.22, -1, 1)
    const throttle = pose.speed > 25 ? 0 : 0.45
    const brake = pose.speed > 27 || (Math.abs(error) > 0.8 && pose.speed > 18) ? 0.5 : 0
    vehicle.update({ steering, throttle, brake }, 1 / 60)

    const next = vehicle.getPose()
    const yawRate = Math.abs(normalize(next.rotation - pose.rotation) * 60)
    const projection = path.project(next.position)
    const quaternion = next.quaternion
    const upY = 1 - 2 * (quaternion.x * quaternion.x + quaternion.z * quaternion.z)
    maxSlip = Math.max(maxSlip, next.lateralSlip)
    maxYawRate = Math.max(maxYawRate, yawRate)
    minUpY = Math.min(minUpY, upY)
    if (Math.abs(projection.lateral) > path.data.width / 2) offTrackSteps += 1
  }

  const pose = vehicle.getPose()
  expect(pose.position.every(Number.isFinite)).toBe(true)
  expect(pose.speed).toBeGreaterThan(1)
  expect(offTrackSteps).toBe(0)
  expect(maxSlip).toBeLessThan(0.2)
  expect(maxYawRate).toBeLessThan(3)
  expect(minUpY).toBeGreaterThan(0.5)
}, 30_000)
