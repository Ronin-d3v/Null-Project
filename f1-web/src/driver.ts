import * as THREE from 'three'

export interface DriverVisual {
  root: THREE.Group
  update(steering: number): void
  setVisible(visible: boolean): void
}

const UP = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)

function material(color: number, roughness = 0.75): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness })
}

function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: THREE.Vector3
): THREE.Mesh {
  const result = new THREE.Mesh(geometry, material)
  result.position.copy(position)
  result.castShadow = true
  result.receiveShadow = true
  return result
}

function placeLimb(limb: THREE.Mesh, start: THREE.Vector3, end: THREE.Vector3): void {
  const direction = end.clone().sub(start)
  const length = Math.max(direction.length(), 0.001)
  limb.position.copy(start).add(end).multiplyScalar(0.5)
  limb.scale.set(1, length, 1)
  limb.quaternion.setFromUnitVectors(UP, direction.normalize())
}

export function createDriver(steeringCenter: THREE.Vector3): DriverVisual {
  const root = new THREE.Group()
  root.name = 'driver'
  const origin = steeringCenter.clone().add(new THREE.Vector3(0, -0.08, 0.52))
  root.position.copy(origin)

  const suit = material(0x17324d)
  const accent = material(0xd7193f)
  const helmetMaterial = material(0xf0f2f4, 0.35)
  const visorMaterial = material(0x11151b, 0.2)
  const skinMaterial = material(0x8d5a3c)

  root.add(
    mesh(new THREE.CapsuleGeometry(0.17, 0.34, 4, 8), suit, new THREE.Vector3(0, 0.32, 0.12)),
    mesh(new THREE.BoxGeometry(0.34, 0.12, 0.24), accent, new THREE.Vector3(0, 0.18, 0.12)),
    mesh(new THREE.SphereGeometry(0.15, 16, 12), helmetMaterial, new THREE.Vector3(0, 0.75, -0.02)),
    mesh(new THREE.BoxGeometry(0.23, 0.075, 0.035), visorMaterial, new THREE.Vector3(0, 0.76, -0.145)),
    mesh(new THREE.SphereGeometry(0.045, 8, 6), skinMaterial, new THREE.Vector3(-0.17, 0.52, 0)),
    mesh(new THREE.SphereGeometry(0.045, 8, 6), skinMaterial, new THREE.Vector3(0.17, 0.52, 0))
  )

  const arms = [-1, 1].map((side) => {
    const arm = mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 1, 8),
      suit,
      new THREE.Vector3()
    )
    root.add(arm)
    return { side, arm, shoulder: new THREE.Vector3(side * 0.17, 0.52, 0) }
  })

  const update = (steering: number): void => {
    const steeringRotation = -THREE.MathUtils.clamp(steering, -1, 1) * Math.PI
    for (const { side, arm, shoulder } of arms) {
      const grip = new THREE.Vector3(side * 0.13, 0, 0)
        .applyAxisAngle(Z_AXIS, steeringRotation)
        .add(steeringCenter)
        .sub(origin)
      placeLimb(arm, shoulder, grip)
    }
  }

  update(0)
  return {
    root,
    update,
    setVisible(visible: boolean): void {
      root.visible = visible
    },
  }
}
