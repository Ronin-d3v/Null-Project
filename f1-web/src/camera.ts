import * as THREE from 'three'

export type CameraMode = 'onboard' | 'chase'
export type Vec3 = [number, number, number]

export interface CameraPose {
  position: Vec3
  target: Vec3
}

export function getCockpitCameraPose(
  position: Vec3,
  rotation: number,
  quaternion?: { x: number; y: number; z: number; w: number }
): CameraPose {
  let forward = new THREE.Vector3(-Math.sin(rotation), 0, -Math.cos(rotation))
  let up = new THREE.Vector3(0, 1, 0)
  if (quaternion) {
    const orientation = new THREE.Quaternion(
      quaternion.x,
      quaternion.y,
      quaternion.z,
      quaternion.w
    )
    forward = new THREE.Vector3(0, 0, -1).applyQuaternion(orientation)
    up = new THREE.Vector3(0, 1, 0).applyQuaternion(orientation)
  }
  return {
    position,
    target: [
      position[0] + forward.x * 20 - up.x * 0.08,
      position[1] + forward.y * 20 - up.y * 0.08,
      position[2] + forward.z * 20 - up.z * 0.08,
    ],
  }
}

export function getCameraPose(
  carPosition: Vec3,
  rotation: number,
  mode: CameraMode
): CameraPose {
  const forwardX = -Math.sin(rotation)
  const forwardZ = -Math.cos(rotation)

  if (mode === 'onboard') {
    return {
      position: [
        carPosition[0] - forwardX * 0.25,
        carPosition[1] + 0.65,
        carPosition[2] - forwardZ * 0.25,
      ],
      target: [
        carPosition[0] + forwardX * 15,
        carPosition[1] + 0.45,
        carPosition[2] + forwardZ * 15,
      ],
    }
  }

  return {
    position: [
      carPosition[0] - forwardX * 8,
      carPosition[1] + 4,
      carPosition[2] - forwardZ * 8,
    ],
    target: [
      carPosition[0] + forwardX * 4,
      carPosition[1],
      carPosition[2] + forwardZ * 4,
    ],
  }
}
