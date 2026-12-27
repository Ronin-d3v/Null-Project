import { describe, expect, it } from 'vitest'
import { isPedalPressed } from './pedalState'
import type { Pedal } from './pedalState'

describe('pedal touch state', () => {
  it('keeps gas pressed while another finger still holds it', () => {
    const pointers = new Map<number, Pedal>([
      [1, 'gas'],
      [2, 'gas'],
    ])
    const keyboard = new Set<Pedal>()

    pointers.delete(1)
    expect(isPedalPressed(pointers, keyboard, 'gas')).toBe(true)
    pointers.delete(2)
    expect(isPedalPressed(pointers, keyboard, 'gas')).toBe(false)
  })

  it('tracks gas and brake independently', () => {
    const pointers = new Map<number, Pedal>([
      [1, 'gas'],
      [2, 'brake'],
    ])
    const keyboard = new Set<Pedal>()

    expect(isPedalPressed(pointers, keyboard, 'gas')).toBe(true)
    expect(isPedalPressed(pointers, keyboard, 'brake')).toBe(true)
  })

  it('supports keyboard pedal input', () => {
    const pointers = new Map<number, Pedal>()
    const keyboard = new Set<Pedal>(['brake'])

    expect(isPedalPressed(pointers, keyboard, 'brake')).toBe(true)
    expect(isPedalPressed(pointers, keyboard, 'gas')).toBe(false)
  })
})
