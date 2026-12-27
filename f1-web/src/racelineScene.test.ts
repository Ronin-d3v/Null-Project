import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  getRacelineCollisionMeshes,
  isRacelineCollisionMesh,
  normalizeRacelineMeshName,
} from './racelineScene'

function meshNamed(name: string): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial()
  )
  mesh.name = name
  return mesh
}

describe('Raceline collision mesh selection', () => {
  it('normalizes glTF names after Three.js sanitization', () => {
    expect(normalizeRacelineMeshName('road/asphalt')).toBe('roadasphalt')
    expect(isRacelineCollisionMesh('road.asphalt')).toBe(true)
    expect(isRacelineCollisionMesh('pitlane/excavated-shoulder/runoff')).toBe(true)
    expect(isRacelineCollisionMesh('terrain-ground-finish-0')).toBe(true)
  })

  it('selects driving surfaces and barriers but not decorative foliage', () => {
    const root = new THREE.Group()
    const road = meshNamed('road/asphalt')
    const terrain = meshNamed('terrain-ground-finish-0')
    const barrier = meshNamed('barriers/steel')
    const foliage = meshNamed('scenery/leaves')
    root.add(road, terrain, barrier, foliage)

    expect(getRacelineCollisionMeshes(root)).toEqual([road, terrain, barrier])
    expect(isRacelineCollisionMesh('scenery/leaves')).toBe(false)
  })
})
