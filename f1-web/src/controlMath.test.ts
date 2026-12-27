import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SENSITIVITY,
  MAX_SENSITIVITY,
  MIN_SENSITIVITY,
  STEERING_DRAG_RANGE,
  combineSteering,
  keyboardInputKey,
  normalizeAngle,
  normalizeSensitivity,
  steeringFromDrag,
  steeringWheelAngle,
} from './controlMath'

describe('mobile steering math', () => {
  it('steers left for a counter-clockwise wheel drag', () => {
    expect(steeringFromDrag(0, -STEERING_DRAG_RANGE / 2, 1)).toBeCloseTo(0.5)
  })

  it('steers right for a clockwise wheel drag', () => {
    expect(steeringFromDrag(0, STEERING_DRAG_RANGE / 2, 1)).toBeCloseTo(-0.5)
  })

  it('clamps the wheel at full lock', () => {
    expect(steeringFromDrag(0, -STEERING_DRAG_RANGE * 2, 1)).toBe(1)
    expect(steeringFromDrag(0, STEERING_DRAG_RANGE * 2, 1)).toBe(-1)
  })

  it('applies sensitivity without losing the steering limits', () => {
    expect(steeringFromDrag(0, -STEERING_DRAG_RANGE / 2, 2)).toBeCloseTo(1)
    expect(steeringFromDrag(0, STEERING_DRAG_RANGE / 2, 0.5)).toBeCloseTo(-0.25)
  })

  it('keeps drag deltas continuous across the angle wrap', () => {
    expect(normalizeAngle(Math.PI + 0.1)).toBeCloseTo(-Math.PI + 0.1)
  })

  it('combines keyboard and touch steering safely', () => {
    expect(combineSteering(1, 1)).toBe(1)
    expect(combineSteering(1, -1)).toBe(0)
    expect(combineSteering(-1, -1)).toBe(-1)
  })

  it('normalizes invalid and out-of-range sensitivity values', () => {
    expect(normalizeSensitivity(Number.NaN)).toBe(DEFAULT_SENSITIVITY)
    expect(normalizeSensitivity(0)).toBe(MIN_SENSITIVITY)
    expect(normalizeSensitivity(3)).toBe(MAX_SENSITIVITY)
  })

  it('maps steering to a racing wheel angle of plus or minus 180 degrees', () => {
    expect(steeringWheelAngle(1)).toBe(-180)
    expect(steeringWheelAngle(-1)).toBe(180)
    expect(steeringWheelAngle(0)).toBe(0)
  })

  it('uses physical key codes independently of keyboard layout', () => {
    expect(keyboardInputKey({ key: 'ц', code: 'KeyW' })).toBe('w')
    expect(keyboardInputKey({ key: 'с', code: 'KeyC' })).toBe('c')
    expect(keyboardInputKey({ key: 'ArrowLeft', code: 'ArrowLeft' })).toBe('arrowleft')
  })
})
