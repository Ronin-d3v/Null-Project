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
    expect(force.x).toBeCloseTo(-2143.75)
    expect(force.y).toBeCloseTo(-9800)
  })

  it('reverses drag direction with the velocity vector', () => {
    const force = getAerodynamicForces([0, 0, -50])
    expect(force.z).toBeGreaterThan(0)
    expect(force.y).toBeLessThan(0)
  })

  it('uses horizontal speed without adding artificial vertical or steering forces', () => {
    const level = getAerodynamicForces([60, 0, 0])
    const descending = getAerodynamicForces([60, -20, 0])
    expect(descending).toEqual(level)
  })

  it('does not create downforce from vertical motion alone', () => {
    expect(getAerodynamicForces([0, 20, 0])).toEqual({ x: 0, y: 0, z: 0 })
  })

  it('increases downforce quadratically with speed', () => {
    const at50 = getAerodynamicForces([50, 0, 0])
    const at100 = getAerodynamicForces([100, 0, 0])
    expect(at100.y / at50.y).toBeCloseTo(4)
  })

  it('trades straight-line drag for cornering downforce in active aero mode', () => {
    const straight = getAerodynamicForces([60, 0, 0], 0)
    const corner = getAerodynamicForces([60, 0, 0], 1)
    expect(corner.y).toBeLessThan(straight.y)
    expect(Math.abs(corner.x)).toBeGreaterThan(Math.abs(straight.x))
    expect(getAerodynamicForces([60, 0, 0], 2)).toEqual(corner)
  })
})
