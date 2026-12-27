import * as THREE from 'three'
import type { Vec3 } from './camera'
import { createDriver } from './driver'
import type { DriverVisual } from './driver'
import { WHEEL_RADIUS, getAxleSteeringAngles } from './vehicleDynamics'
import type { WheelId, WheelNodeState } from './vehicleDynamics'

export interface CarWheelVisual {
  id: WheelId
  front: boolean
  yaw: THREE.Group
  roll: THREE.Group
  baseY: number
}

export interface CarVisual {
  root: THREE.Group
  wheels: readonly CarWheelVisual[]
  driver: DriverVisual
  setDriverVisible(visible: boolean): void
  setWheelsVisible(visible: boolean): void
  update(
    steering: number,
    speed: number,
    delta: number,
    wheelNodes?: readonly WheelNodeState[]
  ): void
  getRearWheelPositions(): Vec3[]
  getCockpitPosition(): Vec3
}

interface WheelDefinition {
  id: WheelId
  prefix: string
  legacyName: string
  front: boolean
}

const WHEEL_DEFINITIONS: WheelDefinition[] = [
  { id: 'FL', prefix: 'WHEEL_LF_', legacyName: 'Wheel_FL', front: true },
  { id: 'FR', prefix: 'WHEEL_RF_', legacyName: 'Wheel_FR', front: true },
  { id: 'RL', prefix: 'WHEEL_LR_', legacyName: 'Wheel_RL', front: false },
  { id: 'RR', prefix: 'WHEEL_RR_', legacyName: 'Wheel_RR', front: false },
]

const ROLLING_MATERIAL = /TIRE|TYRE|WHEEL_HUB|RIM/i
const STEERING_MATERIAL = /STEERINGWHEEL|SW_DECALS|ERS_LEDS|GENERIC_LCD|VEHICLE_REVS|CARBON4|NUMBER_16/i

function materialNames(mesh: THREE.Mesh): string[] {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  return materials.map((material) => material.name)
}

function findWheelRoot(model: THREE.Object3D, definition: WheelDefinition): THREE.Object3D | null {
  let result: THREE.Object3D | null = null
  model.traverse((object) => {
    if (result) return
    if (object.name === definition.legacyName || object.name.startsWith(definition.prefix)) {
      result = object
    }
  })
  return result
}

function toRootLocal(root: THREE.Group, point: THREE.Vector3): THREE.Vector3 {
  root.updateMatrixWorld(true)
  return root.worldToLocal(point.clone())
}

function meshCenter(mesh: THREE.Mesh): THREE.Vector3 {
  return new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3())
}

function createWheel(
  root: THREE.Group,
  model: THREE.Object3D,
  definition: WheelDefinition
): CarWheelVisual | null {
  const wheelRoot = findWheelRoot(model, definition)
  if (!wheelRoot) return null
  root.updateMatrixWorld(true)
  const center = toRootLocal(root, new THREE.Box3().setFromObject(wheelRoot).getCenter(new THREE.Vector3()))
  const yaw = new THREE.Group()
  yaw.name = `wheel-${definition.id}-yaw`
  yaw.position.copy(center)
  const roll = new THREE.Group()
  roll.name = `wheel-${definition.id}-roll`
  yaw.add(roll)
  root.add(yaw)
  root.updateMatrixWorld(true)

  const meshes: THREE.Mesh[] = []
  wheelRoot.traverse((object) => {
    if (object instanceof THREE.Mesh) meshes.push(object)
  })
  for (const mesh of meshes) {
    yaw.attach(mesh)
    if (materialNames(mesh).some((name) => ROLLING_MATERIAL.test(name))) {
      roll.attach(mesh)
    }
  }
  return { id: definition.id, front: definition.front, yaw, roll, baseY: center.y }
}

function createSteeringPivot(root: THREE.Group, model: THREE.Object3D): {
  pivot: THREE.Group | null
  center: THREE.Vector3
} {
  let steeringRoot: THREE.Object3D | null = null
  model.traverse((object) => {
    if (steeringRoot) return
    if (/^STEER_HR_/i.test(object.name) || /steering_wheel/i.test(object.name)) {
      steeringRoot = object
    }
  })

  let seed: THREE.Mesh | null = null
  if (!steeringRoot) {
    model.traverse((object) => {
      if (seed || !(object instanceof THREE.Mesh)) return
      if (materialNames(object).some((name) => /STEERINGWHEEL(?!_DECAL)/i.test(name))) {
        seed = object
      }
    })
  }

  const candidates: THREE.Mesh[] = []
  let center: THREE.Vector3
  if (steeringRoot) {
    center = new THREE.Box3().setFromObject(steeringRoot).getCenter(new THREE.Vector3())
  } else if (seed) {
    center = meshCenter(seed)
  } else {
    return { pivot: null, center: new THREE.Vector3(0, 0.8, 0) }
  }

  if (!steeringRoot) {
    model.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      if (!materialNames(object).some((name) => STEERING_MATERIAL.test(name))) return
      if (meshCenter(object).distanceTo(center) <= 0.35) candidates.push(object)
    })
  }

  const localCenter = toRootLocal(root, center)
  const pivot = new THREE.Group()
  pivot.name = 'steering-wheel-pivot'
  pivot.position.copy(localCenter)
  root.add(pivot)
  root.updateMatrixWorld(true)
  if (steeringRoot) {
    pivot.attach(steeringRoot)
  } else {
    for (const mesh of candidates) pivot.attach(mesh)
  }
  return { pivot, center: localCenter }
}

export function createCarVisual(source: THREE.Object3D): CarVisual {
  const root = new THREE.Group()
  root.name = 'car-visual'
  const model = source
  model.rotation.y = Math.PI
  model.updateMatrixWorld(true)
  const initialBounds = new THREE.Box3().setFromObject(model)
  const initialCenter = initialBounds.getCenter(new THREE.Vector3())
  model.position.y -= initialBounds.min.y
  model.position.z -= initialCenter.z
  root.add(model)
  root.updateMatrixWorld(true)

  const steering = createSteeringPivot(root, model)
  const cockpitAnchor = new THREE.Object3D()
  cockpitAnchor.name = 'cockpit-anchor'
  cockpitAnchor.position.copy(steering.center).add(new THREE.Vector3(0, 0.28, 0.38))
  root.add(cockpitAnchor)
  const driver = createDriver(steering.center)
  root.add(driver.root)

  const wheels = WHEEL_DEFINITIONS.map((definition) => createWheel(root, model, definition))
    .filter((wheel): wheel is CarWheelVisual => wheel !== null)
  let spin = 0

  return {
    root,
    wheels,
    driver,
    setDriverVisible(visible: boolean): void {
      driver.setVisible(visible)
    },
    setWheelsVisible(visible: boolean): void {
      for (const wheel of wheels) wheel.yaw.visible = visible
    },
    update(
      steeringInput: number,
      speed: number,
      delta: number,
      wheelNodes: readonly WheelNodeState[] = []
    ): void {
      const steeringAngle = THREE.MathUtils.clamp(steeringInput, -1, 1)
      const axleSteering = getAxleSteeringAngles(steeringAngle, speed)
      const nodes = new Map(wheelNodes.map((node) => [node.id, node]))
      spin -= (speed / WHEEL_RADIUS) * Math.max(0, delta)
      for (const wheel of wheels) {
        const node = nodes.get(wheel.id)
        const fallbackSteering = wheel.id === 'FL' ? axleSteering.left : axleSteering.right
        const yawAngle = wheel.front
          ? (node?.steering ?? fallbackSteering)
          : 0
        wheel.yaw.rotation.y = yawAngle === 0 ? 0 : yawAngle
        wheel.yaw.position.y = wheel.baseY + (node?.suspensionOffset ?? 0)
        wheel.roll.rotation.x = node
          ? -node.rotation
          : spin % (Math.PI * 2)
      }
      if (steering.pivot) {
        const steeringAngleZ = -steeringAngle * Math.PI
        steering.pivot.rotation.z = steeringAngleZ === 0 ? 0 : steeringAngleZ
      }
      driver.update(steeringAngle)
    },
    getRearWheelPositions(): Vec3[] {
      root.updateMatrixWorld(true)
      return wheels
        .filter((wheel) => !wheel.front)
        .map((wheel) => {
          const position = wheel.roll.getWorldPosition(new THREE.Vector3())
          return [position.x, position.y, position.z] as Vec3
        })
    },
    getCockpitPosition(): Vec3 {
      root.updateMatrixWorld(true)
      const position = cockpitAnchor.getWorldPosition(new THREE.Vector3())
      return [position.x, position.y, position.z] as Vec3
    },
  }
}
