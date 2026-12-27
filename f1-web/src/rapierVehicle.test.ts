import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { getTrimeshData, quaternionFromYaw } from './rapierVehicle'

describe('Rapier vehicle helpers', () => {
  it('bakes model transforms into trimesh vertices', () => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.MeshBasicMaterial()
    )
    mesh.position.set(10, 2, 20)
    mesh.rotation.y = Math.PI / 2
    mesh.scale.setScalar(2)
    const data = getTrimeshData(mesh)

    expect(data).not.toBeNull()
    if (!data) throw new Error('Missing trimesh data')
    expect(data.vertices).toHaveLength(mesh.geometry.getAttribute('position').count * 3)
    expect(data.indices).toHaveLength(mesh.geometry.index?.count ?? 0)
    const min = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY]
    const max = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY]
    for (let index = 0; index < data.vertices.length; index += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], data.vertices[index + axis])
        max[axis] = Math.max(max[axis], data.vertices[index + axis])
      }
    }
    expect(min[0]).toBeCloseTo(8)
    expect(min[1]).toBeCloseTo(0)
    expect(min[2]).toBeCloseTo(18)
    expect(max[0]).toBeCloseTo(12)
    expect(max[1]).toBeCloseTo(4)
    expect(max[2]).toBeCloseTo(22)
  })

  it('ignores objects without mesh geometry', () => {
    expect(getTrimeshData(new THREE.Group())).toBeNull()
  })

  it('creates a normalized yaw quaternion', () => {
    const quaternion = quaternionFromYaw(Math.PI / 2)
    expect(quaternion.x).toBe(0)
    expect(quaternion.y).toBeCloseTo(Math.SQRT1_2)
    expect(quaternion.z).toBe(0)
    expect(quaternion.w).toBeCloseTo(Math.SQRT1_2)
    expect(
      quaternion.x ** 2 + quaternion.y ** 2 + quaternion.z ** 2 + quaternion.w ** 2
    ).toBeCloseTo(1)
  })
})
