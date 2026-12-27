import { describe, expect, it } from 'vitest'
import { formatLapTime } from './hud'
import { getGear } from './telemetry'

describe('HUD values', () => {
  it('formats lap and best-lap times', () => {
    expect(formatLapTime(0)).toBe('00:00.000')
    expect(formatLapTime(65.432)).toBe('01:05.432')
    expect(formatLapTime(59.9996)).toBe('01:00.000')
  })

  it('derives gear from signed vehicle speed', () => {
    expect(getGear(-2)).toBe('R')
    expect(getGear(0)).toBe('N')
    expect(getGear(50)).toBe('5')
    expect(getGear(100)).toBe('8')
  })
})
