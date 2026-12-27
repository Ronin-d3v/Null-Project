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
  expect(visual.root.getObjectByName('steering-wheel-pivot')).not.toBeNull()
  visual.update(0.5, 20, 1 / 60)
  expect(visual.getRearWheelPositions()).toHaveLength(2)
  expect(visual.getCockpitPosition().every(Number.isFinite)).toBe(true)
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
}, 30_000)
