import { clamp } from './controlMath'

export const MAX_PHYSICS_SPEED = 100
export const IDLE_RPM = 4000
export const MAX_RPM = 12000

export interface Telemetry {
  speedKmh: number
  rpm: number
  rpmRatio: number
}

export function getTelemetry(speed: number): Telemetry {
  const normalizedSpeed = clamp(speed / MAX_PHYSICS_SPEED, 0, 1)
  const rpm = Math.round(IDLE_RPM + normalizedSpeed * (MAX_RPM - IDLE_RPM))

  return {
    speedKmh: Math.round(normalizedSpeed * MAX_PHYSICS_SPEED * 3.6),
    rpm,
    rpmRatio: rpm / MAX_RPM,
  }
}
