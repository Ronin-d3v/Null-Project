import * as THREE from 'three'
import { clamp } from './controlMath'

export const CAR_COLLISION_RADIUS = 1

export interface CollisionBox {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

const SURFACE_PATTERN =
  /track-surface|grid-box-marking|pit-lane|paddock-apron|run-off-gravel|kerb-section/
const OBSTACLE_PATTERN =
  /tyre-wall|barrier-board|spectator-fence|pit-garage|grandstand|race-control|tyre-stack|rental-kart|junior-kart|track-sign|flag-post|apex-marker|bollard/

export function circleIntersectsBox(
  x: number,
  z: number,
  radius: number,
  box: CollisionBox
): boolean {
  const closestX = clamp(x, box.minX, box.maxX)
  const closestZ = clamp(z, box.minZ, box.maxZ)
  const dx = x - closestX
  const dz = z - closestZ
  return dx * dx + dz * dz <= radius * radius
}

export class CollisionWorld {
  private readonly surfaces: THREE.Mesh[]
  private readonly obstacles: CollisionBox[]
  private readonly raycaster = new THREE.Raycaster()
  private readonly rayOrigin = new THREE.Vector3()
  private readonly rayDirection = new THREE.Vector3(0, -1, 0)

  constructor(track: THREE.Object3D) {
    track.updateMatrixWorld(true)
    const surfaces: THREE.Mesh[] = []
    const obstacles: CollisionBox[] = []

    track.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      if (SURFACE_PATTERN.test(object.name)) surfaces.push(object)
      if (!OBSTACLE_PATTERN.test(object.name)) return

      const box = new THREE.Box3().setFromObject(object)
      if (box.max.y - box.min.y < 0.25) return
      obstacles.push({
        minX: box.min.x,
        maxX: box.max.x,
        minZ: box.min.z,
        maxZ: box.max.z,
      })
    })

    this.surfaces = surfaces
    this.obstacles = obstacles
  }

  isPositionValid(position: readonly number[]): boolean {
    const x = position[0]
    const z = position[2]

    for (const box of this.obstacles) {
      if (circleIntersectsBox(x, z, CAR_COLLISION_RADIUS, box)) return false
    }

    this.rayOrigin.set(x, 10, z)
    this.raycaster.set(this.rayOrigin, this.rayDirection)
    this.raycaster.far = 20
    return this.raycaster.intersectObjects(this.surfaces, false).length > 0
  }
}
