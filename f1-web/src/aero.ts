export interface Force {
  x: number
  y: number
  z: number
}

const AIR_DENSITY = 1.225
const DRAG_CDA = 0.35
const DOWNFORCE_CLA = 0.35

export function getAerodynamicForces(velocity: readonly number[]): Force {
  const [x, y, z] = velocity
  const speed = Math.hypot(x, y, z)
  if (speed < 0.01) return { x: 0, y: 0, z: 0 }

  const dynamicPressure = 0.5 * AIR_DENSITY * speed * speed
  const drag = dynamicPressure * DRAG_CDA
  const downforce = dynamicPressure * DOWNFORCE_CLA
  return {
    x: x === 0 ? 0 : -(x / speed) * drag,
    y: -downforce,
    z: z === 0 ? 0 : -(z / speed) * drag,
  }
}
