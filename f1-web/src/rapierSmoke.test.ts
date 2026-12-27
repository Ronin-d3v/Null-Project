import * as THREE from 'three'
import { expect, it } from 'vitest'
import trackData from '../public/data/silverstone.json'
import { RapierVehicle } from './rapierVehicle'
import { TrackPath, buildTrack } from './track'
import type { TrackData } from './track'

it('drives on the real Silverstone road with an environment obstacle registered', async () => {
  const path = new TrackPath(trackData as unknown as TrackData)
  const track = buildTrack(path)
  const road = track.children[0] as THREE.Mesh
  const vehicle = await RapierVehicle.create(path, road)
  const obstacle = new THREE.Mesh(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.MeshBasicMaterial()
  )
  obstacle.position.set(1001, 1, 1001)
  vehicle.addObstacle(obstacle)
  vehicle.reset(path.getStartPose())
  for (let index = 0; index < 120; index += 1) {
    vehicle.update({ steering: 0, throttle: 1, brake: 0 }, 1 / 60)
  }
  const pose = vehicle.getPose()
  expect(Number.isFinite(pose.position[0])).toBe(true)
  expect(Number.isFinite(pose.position[1])).toBe(true)
  expect(Number.isFinite(pose.position[2])).toBe(true)
  expect(pose.speed).toBeGreaterThan(1)
})
