import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  getRacelineCollisionMeshes,
  getRacelineSolidCollisionMeshes,
  isRacelineCollisionMesh,
  isRacelineSolidMesh,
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

  it('selects solid environment proxies without selecting foliage or water', () => {
    const root = new THREE.Group()
    const separator = meshNamed('pitlane/separator')
    const stand = meshNamed('stand-map-01/roof')
    const foliage = meshNamed('scenery/leaves')
    const water = meshNamed('water-1/water')
    root.add(separator, stand, foliage, water)

    expect(getRacelineSolidCollisionMeshes(root)).toEqual([separator, stand])
    expect(isRacelineSolidMesh('hero-01-architecture/structure')).toBe(true)
    expect(isRacelineSolidMesh('scenery/leaves')).toBe(false)
    expect(isRacelineSolidMesh('water-1/water')).toBe(false)
  })
})
