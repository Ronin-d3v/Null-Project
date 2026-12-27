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

it('drives on an elevated Raceline collision surface', async () => {
  const path = new TrackPath({
    name: 'Elevated test circuit',
    width: 20,
    length: 40,
    points: [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ],
    elevationMetres: [5, 5, 5, 5, 5],
  })
  const scene = new THREE.Group()
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  )
  road.name = 'road/asphalt'
  road.rotation.x = -Math.PI / 2
  road.position.y = 5
  scene.add(road)

  const vehicle = await RapierVehicle.createFromScene(path, scene)
  vehicle.reset(path.getStartPose())
  for (let index = 0; index < 120; index += 1) {
    vehicle.update({ steering: 0, throttle: 1, brake: 0 }, 1 / 60)
  }
  const pose = vehicle.getPose()
  expect(pose.position[0]).toBeGreaterThan(1)
  expect(pose.position[1]).toBeGreaterThan(4)
  expect(pose.speed).toBeGreaterThan(1)
})

it('delivers the same fixed simulation steps across frame rates', async () => {
  const path = new TrackPath({
    name: 'Fixed-step test circuit',
    width: 20,
    length: 40,
    points: [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ],
  })
  const scene = new THREE.Group()
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  )
  road.name = 'road/asphalt'
  road.rotation.x = -Math.PI / 2
  scene.add(road)

  const fineVehicle = await RapierVehicle.createFromScene(path, scene)
  const coarseVehicle = await RapierVehicle.createFromScene(path, scene)
  fineVehicle.reset(path.getStartPose())
  coarseVehicle.reset(path.getStartPose())
  const input = { steering: 0, throttle: 1, brake: 0 }
  for (let index = 0; index < 60; index += 1) {
    fineVehicle.update(input, 1 / 60)
  }
  for (let index = 0; index < 10; index += 1) {
    coarseVehicle.update(input, 0.1)
  }

  const fine = fineVehicle.getPose()
  const coarse = coarseVehicle.getPose()
  for (let axis = 0; axis < 3; axis += 1) {
    expect(fine.position[axis]).toBeCloseTo(coarse.position[axis], 4)
  }
  expect(fine.speed).toBeCloseTo(coarse.speed, 4)
})

it('collides with a Raceline barrier instead of passing through it', async () => {
  const path = new TrackPath({
    name: 'Barrier test circuit',
    width: 20,
    length: 80,
    points: [
      [0, 0],
      [20, 0],
      [20, 20],
      [0, 20],
      [0, 0],
    ],
  })
  const scene = new THREE.Group()
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  )
  road.name = 'road/asphalt'
  road.rotation.x = -Math.PI / 2
  const barrier = new THREE.Mesh(
    new THREE.BoxGeometry(1, 4, 30),
    new THREE.MeshBasicMaterial()
  )
  barrier.name = 'barriers/steel'
  barrier.position.set(5, 2, 0)
  scene.add(road, barrier)

  const vehicle = await RapierVehicle.createFromScene(path, scene)
  vehicle.reset(path.getStartPose())
  for (let index = 0; index < 120; index += 1) {
    vehicle.update({ steering: 0, throttle: 1, brake: 0 }, 1 / 60)
  }
  const pose = vehicle.getPose()
  expect(pose.position[0]).toBeLessThan(6)
  expect(pose.position.every(Number.isFinite)).toBe(true)
})

it('keeps the vehicle controllable during a long acceleration and after reset', async () => {
  const path = new TrackPath({
    name: 'Acceleration test circuit',
    width: 20,
    length: 100,
    points: [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
      [0, 0],
    ],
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
  for (let index = 0; index < 300; index += 1) {
    vehicle.update({ steering: 0, throttle: 1, brake: 0 }, 1 / 60)
  }
  const pose = vehicle.getPose()
  expect(pose.speed).toBeGreaterThan(50)
  expect(pose.speed).toBeLessThan(100)
  expect(pose.position.every(Number.isFinite)).toBe(true)

  vehicle.reset(path.getStartPose())
  expect(vehicle.getDifferentialState()).toEqual({
    locking: 0,
    leftForce: 0,
    rightForce: 0,
  })
  for (let index = 0; index < 60; index += 1) {
    vehicle.update({ steering: 0, throttle: 1, brake: 0 }, 1 / 60)
  }
  expect(vehicle.getPose().speed).toBeGreaterThan(1)
})

it('collides with a solid environment proxy', async () => {
  const path = new TrackPath({
    name: 'Solid environment test circuit',
    width: 20,
    length: 80,
    points: [
      [0, 0],
      [20, 0],
      [20, 20],
      [0, 20],
      [0, 0],
    ],
  })
  const scene = new THREE.Group()
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  )
  road.name = 'road/asphalt'
  road.rotation.x = -Math.PI / 2
  const solid = new THREE.Mesh(
    new THREE.BoxGeometry(1, 4, 30),
    new THREE.MeshBasicMaterial()
  )
  solid.name = 'stand-map-01/roof'
  solid.position.set(5, 2, 0)
  scene.add(road, solid)

  const vehicle = await RapierVehicle.createFromScene(path, scene)
  vehicle.reset(path.getStartPose())
  for (let index = 0; index < 120; index += 1) {
    vehicle.update({ steering: 0, throttle: 1, brake: 0 }, 1 / 60)
  }
  const pose = vehicle.getPose()
  expect(pose.position[0]).toBeGreaterThan(1)
  expect(pose.position[0]).toBeLessThan(6)
  expect(pose.position.every(Number.isFinite)).toBe(true)
})

it('provides a power-limited launch and four synchronized wheel nodes', async () => {
  const path = new TrackPath({
    name: 'Launch and wheel-node test circuit',
    width: 20,
    length: 100,
    points: [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
      [0, 0],
    ],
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
  let launchSteps = 0
  while (launchSteps < 360 && vehicle.getPose().speed < 100 / 3.6) {
    vehicle.update({ steering: 0, throttle: 1, brake: 0 }, 1 / 60)
    launchSteps += 1
  }
  const launchSeconds = launchSteps / 60
  expect(launchSeconds).toBeGreaterThan(1.8)
  expect(launchSeconds).toBeLessThan(4)

  for (let index = 0; index < 30; index += 1) {
    vehicle.update({ steering: 0.2, throttle: 0.4, brake: 0 }, 1 / 60)
  }
  const nodes = vehicle.getWheelStates()
  expect(nodes.map((node) => node.id)).toEqual(['FL', 'FR', 'RL', 'RR'])
  expect(nodes[0].steering).toBeGreaterThan(nodes[1].steering)
  expect(nodes[1].steering).toBeGreaterThan(0)
  expect(nodes[2].steering).toBe(0)
  expect(nodes[3].steering).toBe(0)
  const differential = vehicle.getDifferentialState()
  expect(differential.locking).toBeGreaterThan(0)
  expect(differential.rightForce).toBeGreaterThan(differential.leftForce)
  expect(differential.leftForce + differential.rightForce).toBeGreaterThan(0)
  expect(nodes[3].longitudinalForce).toBeGreaterThan(nodes[2].longitudinalForce)
  expect(nodes.some((node) => node.contact)).toBe(true)
  for (const node of nodes) {
    expect(Number.isFinite(node.rotation)).toBe(true)
    expect(Number.isFinite(node.suspensionOffset)).toBe(true)
    expect(Number.isFinite(node.normalLoad)).toBe(true)
    expect(Number.isFinite(node.longitudinalForce)).toBe(true)
    expect(Number.isFinite(node.lateralForce)).toBe(true)
  }
})
