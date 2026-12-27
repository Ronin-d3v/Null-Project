import * as THREE from 'three'
import { PIT_LANE_SIDE, getPitLaneLayout } from './pitLane'
import { createStrip, createWall } from './track'
import type { TrackPath } from './track'

export interface EnvironmentModels {
  pitGarages: THREE.Group
  grandstand: THREE.Group
  controlTower: THREE.Group
  gravelCorner: THREE.Group
}

function placeModel(
  scene: THREE.Scene,
  path: TrackPath,
  model: THREE.Group,
  frameIndex: number,
  side: number,
  offset: number,
  scale = 1,
  front: 1 | -1 = 1
): THREE.Group {
  const frames = path.getFrames()
  const frame = frames[frameIndex % frames.length]
  const placement = model.clone(true)
  placement.position.set(
    frame.x + frame.normalX * side * offset,
    0.05,
    frame.z + frame.normalZ * side * offset
  )
  const trackRotation = Math.atan2(-frame.tangentZ, frame.tangentX)
  const facingRotation =
    front === 1 ? (side === 1 ? Math.PI : 0) : side === -1 ? Math.PI : 0
  placement.rotation.y = trackRotation + facingRotation
  placement.scale.setScalar(scale)
  placement.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true
      object.receiveShadow = true
    }
  })
  scene.add(placement)
  return placement
}

export function buildPitLane(path: TrackPath): THREE.Group {
  const group = new THREE.Group()
  const layout = getPitLaneLayout(path)
  const filter = (index: number) => layout.segments.includes(index)
  const wallFilter = (index: number) => layout.wallSegments.includes(index)
  const pitMaterial = new THREE.MeshStandardMaterial({
    color: 0x30353b,
    roughness: 0.95,
    side: THREE.DoubleSide,
  })
  const lineMaterial = new THREE.MeshStandardMaterial({
    color: 0xe8edf2,
    roughness: 0.8,
    side: THREE.DoubleSide,
  })
  const wallMaterial = new THREE.MeshStandardMaterial({
    color: 0xc4ccd5,
    roughness: 0.7,
    side: THREE.DoubleSide,
  })
  const offset = PIT_LANE_SIDE * (path.data.width / 2 + 7)

  group.add(createStrip(path, offset, 5, 0.045, pitMaterial, filter))
  group.add(
    createStrip(
      path,
      offset + PIT_LANE_SIDE * 2.6,
      0.12,
      0.065,
      lineMaterial,
      (index) => filter(index) && index % 4 === 0
    )
  )
  group.add(
    createWall(
      path,
      PIT_LANE_SIDE * (path.data.width / 2 + 3.5),
      0.65,
      wallMaterial,
      wallFilter
    )
  )
  return group
}

export function addEnvironment(
  scene: THREE.Scene,
  path: TrackPath,
  models: EnvironmentModels
): THREE.Object3D[] {
  scene.add(buildPitLane(path))
  const width = path.data.width
  return [
    placeModel(scene, path, models.pitGarages, 133, PIT_LANE_SIDE, width / 2 + 26),
    placeModel(
      scene,
      path,
      models.grandstand,
      132,
      -PIT_LANE_SIDE,
      width / 2 + 20,
      1,
      -1
    ),
    placeModel(scene, path, models.controlTower, 0, PIT_LANE_SIDE, width / 2 + 35),
    placeModel(scene, path, models.gravelCorner, 54, -1, width / 2 + 45, 0.65),
  ]
}
