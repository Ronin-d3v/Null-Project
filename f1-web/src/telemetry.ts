import { clamp } from './controlMath'
import { MAX_FORWARD_SPEED } from './vehicleDynamics'

export const MAX_PHYSICS_SPEED = MAX_FORWARD_SPEED
export const IDLE_RPM = 4000
export const MAX_RPM = 12000

export interface Telemetry {
  speedKmh: number
  rpm: number
  rpmRatio: number
}

export function getGear(speed: number): string {
  if (speed < -0.5) return 'R'
  if (speed < 1) return 'N'
  const normalizedSpeed = clamp(speed / MAX_PHYSICS_SPEED, 0, 1)
  return String(Math.min(8, Math.floor(normalizedSpeed * 8) + 1))
}

export function getTelemetry(speed: number, throttle = 0): Telemetry {
  const normalizedSpeed = clamp(speed / MAX_PHYSICS_SPEED, 0, 1)
  const launchRpm = normalizedSpeed < 0.02 ? clamp(throttle, 0, 1) * 3000 : 0
  const rpm = Math.min(MAX_RPM, Math.round(IDLE_RPM + normalizedSpeed * (MAX_RPM - IDLE_RPM) + launchRpm))

  return {
    speedKmh: Math.round(normalizedSpeed * MAX_PHYSICS_SPEED * 3.6),
    rpm,
    rpmRatio: rpm / MAX_RPM,
  }
}
