import { describe, expect, it } from 'vitest'
import { getAerodynamicForces } from './aero'

describe('aerodynamic forces', () => {
  it('produces no force at rest', () => {
    expect(getAerodynamicForces([0, 0, 0])).toEqual({ x: 0, y: 0, z: 0 })
  })

  it('opposes motion and presses the car down', () => {
    const force = getAerodynamicForces([100, 0, 0])
    expect(force.x).toBeLessThan(0)
    expect(force.y).toBeLessThan(0)
    expect(force.z).toBe(0)
    expect(force.x).toBeCloseTo(-2143.75)
    expect(force.y).toBeCloseTo(-2143.75)
  })

  it('reverses drag direction with the velocity vector', () => {
    const force = getAerodynamicForces([0, 0, -50])
    expect(force.z).toBeGreaterThan(0)
    expect(force.y).toBeLessThan(0)
  })
})
