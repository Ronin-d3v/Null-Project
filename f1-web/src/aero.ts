export interface Force {
  x: number
  y: number
  z: number
}

const AIR_DENSITY = 1.225
const DRAG_CDA = 0.55
const DOWNFORCE_CLA = 0.8
const STEERING_DOWNFORCE_GAIN = 0.08

export function getAerodynamicForces(
  velocity: readonly number[],
  steering = 0
): Force {
  const [x, , z] = velocity
  const horizontalSpeed = Math.hypot(x, z)
  if (horizontalSpeed < 0.01) return { x: 0, y: 0, z: 0 }

  const dynamicPressure = 0.5 * AIR_DENSITY * horizontalSpeed * horizontalSpeed
  const drag = dynamicPressure * DRAG_CDA
  const steeringFactor = 1 + Math.min(Math.abs(steering), 1) * STEERING_DOWNFORCE_GAIN
  const downforce = dynamicPressure * DOWNFORCE_CLA * steeringFactor
  return {
    x: x === 0 ? 0 : -(x / horizontalSpeed) * drag,
    y: -downforce,
    z: z === 0 ? 0 : -(z / horizontalSpeed) * drag,
  }
}
