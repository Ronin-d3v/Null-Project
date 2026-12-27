import { describe, expect, it } from 'vitest'
import { getAerodynamicForces } from './aero'

describe('aerodynamic forces', () => {
  it('produces no force at rest', () => {
    expect(getAerodynamicForces([0, 0, 0])).toEqual({ x: 0, y: 0, z: 0 })
  })

  it('opposes horizontal motion and applies speed-squared downforce', () => {
    const force = getAerodynamicForces([100, 0, 0])
    expect(force.x).toBeLessThan(0)
    expect(force.y).toBeLessThan(0)
    expect(force.z).toBe(0)
    expect(force.x).toBeCloseTo(-3368.75)
    expect(force.y).toBeCloseTo(-4900)
  })

  it('reverses drag direction with the velocity vector', () => {
    const force = getAerodynamicForces([0, 0, -50])
    expect(force.z).toBeGreaterThan(0)
    expect(force.y).toBeLessThan(0)
  })

  it('adds downforce in a steering input without changing drag', () => {
    const straight = getAerodynamicForces([60, 0, 0], 0)
    const cornering = getAerodynamicForces([60, 0, 0], 1)
    expect(cornering.y).toBeLessThan(straight.y)
    expect(cornering.x).toBeCloseTo(straight.x)
  })

  it('does not create downforce from vertical motion alone', () => {
    expect(getAerodynamicForces([0, 20, 0])).toEqual({ x: 0, y: 0, z: 0 })
  })
})
