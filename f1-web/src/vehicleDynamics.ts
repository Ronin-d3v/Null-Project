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
const MAX_REVERSE_SPEED = 12
const REVERSE_ENGINE_POWER = 140_000
const REVERSE_TRACTION_FORCE = 3_500
const MIN_REVERSE_POWER_SPEED = 4
const REVERSE_SPEED_TAPER_DISTANCE = 4

export type WheelId = 'FL' | 'FR' | 'RL' | 'RR'

export interface WheelLayoutDefinition {
  id: WheelId
  x: number
  y: number
  z: number
  front: boolean
  driven: boolean
}

export const WHEEL_LAYOUT: readonly WheelLayoutDefinition[] = [
  { id: 'FL', x: -0.8, y: 0.55, z: -1.75, front: true, driven: false },
  { id: 'FR', x: 0.8, y: 0.55, z: -1.75, front: true, driven: false },
  { id: 'RL', x: -0.8, y: 0.55, z: 1.85, front: false, driven: true },
  { id: 'RR', x: 0.8, y: 0.55, z: 1.85, front: false, driven: true },
]

const WHEELBASE = Math.abs(WHEEL_LAYOUT[0].z - WHEEL_LAYOUT[2].z)
const TRACK_WIDTH = Math.abs(WHEEL_LAYOUT[0].x - WHEEL_LAYOUT[1].x)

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

export interface AxleSteeringAngles {
  left: number
  right: number
}

export interface DifferentialState {
  locking: number
  leftForce: number
  rightForce: number
}

export interface DifferentialInput {
  totalForce: number
  steering: number
  throttle: number
  forwardSpeed: number
  leftLoad: number
  rightLoad: number
}

export function getRoadSteeringAngle(steering: number, speed: number): number {
  return (
    (clamp(steering, -1, 1) * MAX_STEERING_ANGLE) /
    (1 + Math.abs(speed) * STEERING_SPEED_RESPONSE)
  )
}

export function getAxleSteeringAngles(
  steering: number,
  speed: number
): AxleSteeringAngles {
  const centerAngle = getRoadSteeringAngle(steering, speed)
  const magnitude = Math.abs(centerAngle)
  if (magnitude < 0.0001) return { left: 0, right: 0 }

  const direction = Math.sign(centerAngle)
  const radius = WHEELBASE / Math.tan(magnitude)
  const innerRadius = Math.max(0.5, radius - TRACK_WIDTH / 2)
  const outerRadius = radius + TRACK_WIDTH / 2
  const innerAngle = Math.atan(WHEELBASE / innerRadius)
  const outerAngle = Math.atan(WHEELBASE / outerRadius)

  return direction > 0
    ? { left: innerAngle, right: outerAngle }
    : { left: -outerAngle, right: -innerAngle }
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

export function getReverseDriveForce(forwardSpeed: number, brake: number): number {
  const pedal = clamp(brake, 0, 1)
  if (pedal === 0) return 0
  const reverseSpeed = Math.max(0, -forwardSpeed)
  const powerLimitedForce = REVERSE_ENGINE_POWER / Math.max(
    reverseSpeed,
    MIN_REVERSE_POWER_SPEED
  )
  const tractionLimitedForce = Math.min(REVERSE_TRACTION_FORCE, powerLimitedForce)
  const speedTaper = clamp(
    (MAX_REVERSE_SPEED - reverseSpeed) / REVERSE_SPEED_TAPER_DISTANCE,
    0,
    1
  )
  if (speedTaper === 0) return 0
  return -pedal * tractionLimitedForce * speedTaper
}

export function getLimitedSlipDriveForces(
  input: DifferentialInput
): DifferentialState {
  const totalForce = Math.max(0, input.totalForce)
  const pedal = clamp(input.throttle, 0, 1)
  const direction = input.forwardSpeed < 0 ? -1 : 1
  const turn = input.steering * direction
  if (totalForce === 0 || pedal === 0) {
    return { locking: 0, leftForce: 0, rightForce: 0 }
  }
  if (Math.abs(turn) < 0.001) {
    return { locking: 0, leftForce: totalForce / 2, rightForce: totalForce / 2 }
  }

  const outsideIsRight = turn > 0
  const outsideLoad = outsideIsRight ? input.rightLoad : input.leftLoad
  const insideLoad = outsideIsRight ? input.leftLoad : input.rightLoad
  const loadDifference =
    Math.max(0, outsideLoad - insideLoad) / Math.max(1, outsideLoad + insideLoad)
  const locking = clamp(
    Math.abs(turn) * pedal * 0.8 + loadDifference * 0.4,
    0,
    0.8
  )
  const outsideShare = 0.5 + locking * 0.3
  const leftShare = outsideIsRight ? 1 - outsideShare : outsideShare

  return {
    locking,
    leftForce: totalForce * leftShare,
    rightForce: totalForce * (1 - leftShare),
  }
}
