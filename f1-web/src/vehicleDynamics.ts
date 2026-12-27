import { clamp } from './controlMath'

export const WHEEL_RADIUS = 0.36
export const WHEEL_SUSPENSION_REST_LENGTH = 0.25
export const MAX_FORWARD_SPEED = 100
export const MAX_STEERING_ANGLE = 0.45
export const STEERING_SPEED_RESPONSE = 0.015

const MAX_ENGINE_POWER = 650_000
const MAX_TRACTION_FORCE = 10_000
const MIN_POWER_SPEED = 12
const SPEED_TAPER_DISTANCE = 15

export type WheelId = 'FL' | 'FR' | 'RL' | 'RR'

export interface WheelNodeState {
  id: WheelId
  steering: number
  rotation: number
  suspensionOffset: number
  contact: boolean
  normalLoad: number
  longitudinalForce: number
  lateralForce: number
}

export function getRoadSteeringAngle(steering: number, speed: number): number {
  return (
    (clamp(steering, -1, 1) * MAX_STEERING_ANGLE) /
    (1 + Math.abs(speed) * STEERING_SPEED_RESPONSE)
  )
}

export function getDrivetrainForce(forwardSpeed: number, throttle: number): number {
  const pedal = clamp(throttle, 0, 1)
  if (pedal === 0) return 0
  const speed = Math.max(0, forwardSpeed)
  const powerLimitedForce = MAX_ENGINE_POWER / Math.max(speed, MIN_POWER_SPEED)
  const tractionLimitedForce = Math.min(MAX_TRACTION_FORCE, powerLimitedForce)
  const speedTaper = clamp(
    (MAX_FORWARD_SPEED - speed) / SPEED_TAPER_DISTANCE,
    0,
    1
  )
  return pedal * tractionLimitedForce * speedTaper
}
