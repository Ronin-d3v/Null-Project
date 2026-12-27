export const MIN_SENSITIVITY = 0.5
export const MAX_SENSITIVITY = 2
export const DEFAULT_SENSITIVITY = 1
export const STEERING_DRAG_RANGE = Math.PI * 0.75

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function normalizeSensitivity(value: number): number {
  return Number.isFinite(value)
    ? clamp(value, MIN_SENSITIVITY, MAX_SENSITIVITY)
    : DEFAULT_SENSITIVITY
}

export function normalizeAngle(angle: number): number {
  const fullTurn = Math.PI * 2
  return ((angle + Math.PI) % fullTurn + fullTurn) % fullTurn - Math.PI
}

export function pointerAngle(
  clientX: number,
  clientY: number,
  centerX: number,
  centerY: number
): number {
  return Math.atan2(clientY - centerY, clientX - centerX)
}

export function steeringFromDrag(
  startSteering: number,
  angleDelta: number,
  sensitivity: number
): number {
  const response = angleDelta / STEERING_DRAG_RANGE
  return clamp(
    startSteering - response * normalizeSensitivity(sensitivity),
    -1,
    1
  )
}

export function combineSteering(keyboard: number, touch: number): number {
  return clamp(keyboard + touch, -1, 1)
}

export function keyboardInputKey(event: Pick<KeyboardEvent, 'key' | 'code'>): string {
  if (/^Key[A-Z]$/.test(event.code)) return event.code.slice(3).toLowerCase()
  return event.key.toLowerCase()
}

export function steeringWheelAngle(steering: number): number {
  const angle = -clamp(steering, -1, 1) * 180
  return angle === 0 ? 0 : angle
}
