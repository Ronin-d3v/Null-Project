import { clamp } from './controlMath'

export interface Force {
  x: number
  y: number
  z: number
}

const AIR_DENSITY = 1.225
const STRAIGHT_DRAG_CDA = 0.35
const CORNER_DRAG_CDA = 0.55
const DOWNFORCE_CLA = 1.6
const CORNER_DOWNFORCE_CLA = 0.6

export function getAerodynamicForces(
  velocity: readonly number[],
  cornering = 0
): Force {
  const [x, , z] = velocity
  const horizontalSpeed = Math.hypot(x, z)
  if (horizontalSpeed < 0.01) return { x: 0, y: 0, z: 0 }

  const mode = clamp(cornering, 0, 1)
  const dynamicPressure = 0.5 * AIR_DENSITY * horizontalSpeed * horizontalSpeed
  const dragCoefficient = STRAIGHT_DRAG_CDA + (CORNER_DRAG_CDA - STRAIGHT_DRAG_CDA) * mode
  const downforceCoefficient = DOWNFORCE_CLA + CORNER_DOWNFORCE_CLA * mode
  const drag = dynamicPressure * dragCoefficient
  const downforce = dynamicPressure * downforceCoefficient
  return {
    x: x === 0 ? 0 : -(x / horizontalSpeed) * drag,
    y: -downforce,
    z: z === 0 ? 0 : -(z / horizontalSpeed) * drag,
  }
}
