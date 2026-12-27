import { describe, expect, it } from 'vitest'
import { IDLE_RPM, MAX_RPM, getTelemetry } from './telemetry'

describe('dashboard telemetry', () => {
  it('shows idle values at standstill', () => {
    expect(getTelemetry(0)).toEqual({
      speedKmh: 0,
      rpm: IDLE_RPM,
      rpmRatio: IDLE_RPM / MAX_RPM,
    })
  })

  it('converts physics speed to km/h and rpm', () => {
    expect(getTelemetry(50)).toEqual({
      speedKmh: 180,
      rpm: 8000,
      rpmRatio: 8000 / MAX_RPM,
    })
  })

  it('clamps invalid negative speed to idle', () => {
    expect(getTelemetry(-10).speedKmh).toBe(0)
    expect(getTelemetry(-10).rpm).toBe(IDLE_RPM)
  })

  it('caps the dashboard at maximum speed and rpm', () => {
    expect(getTelemetry(200)).toEqual({
      speedKmh: 360,
      rpm: MAX_RPM,
      rpmRatio: 1,
    })
  })
})
