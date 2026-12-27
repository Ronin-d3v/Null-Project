export type CameraMode = 'onboard' | 'chase'
export type Vec3 = [number, number, number]

export interface CameraPose {
  position: Vec3
  target: Vec3
}

export function getCockpitCameraPose(position: Vec3, rotation: number): CameraPose {
  const forwardX = -Math.sin(rotation)
  const forwardZ = -Math.cos(rotation)
  return {
    position,
    target: [
      position[0] + forwardX * 20,
      position[1] - 0.08,
      position[2] + forwardZ * 20,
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
