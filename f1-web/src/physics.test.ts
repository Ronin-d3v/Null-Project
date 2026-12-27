import { describe, it, expect } from 'vitest'

// Car physics constants
export const MAX_SPEED = 100
export const ACCELERATION = 10
export const BRAKING = 20
export const STEERING_SPEED = 2

// Car state interface
export interface CarState {
  speed: number
  steering: number
}

// Physics update functions
export function accelerate(speed: number, delta: number): number {
  return Math.min(speed + ACCELERATION * delta, MAX_SPEED)
}

export function brake(speed: number, delta: number): number {
  return Math.max(speed - BRAKING * delta, 0)
}

export function steerLeft(steering: number, delta: number): number {
  return Math.min(steering + STEERING_SPEED * delta, 1)
}

export function steerRight(steering: number, delta: number): number {
  return Math.max(steering - STEERING_SPEED * delta, -1)
}

describe('Car Physics', () => {
  describe('acceleration', () => {
    it('should increase speed when accelerating', () => {
      const delta = 0.016 // ~60 FPS
      let speed = 0
      
      for (let i = 0; i < 60; i++) {
        speed = accelerate(speed, delta)
      }
      
      expect(speed).toBeGreaterThan(0)
      expect(speed).toBeLessThanOrEqual(MAX_SPEED)
    })

    it('should not exceed max speed', () => {
      const delta = 0.016
      let speed = 0
      
      // Accelerate for enough iterations to reach max: 100 / (10 * 0.016) = 625
      for (let i = 0; i < 700; i++) {
        speed = accelerate(speed, delta)
      }
      
      expect(speed).toBe(MAX_SPEED)
    })
  })

  describe('braking', () => {
    it('should decrease speed when braking', () => {
      const delta = 0.016
      let speed = 50
      
      for (let i = 0; i < 60; i++) {
        speed = brake(speed, delta)
      }
      
      expect(speed).toBeLessThan(50)
      expect(speed).toBeGreaterThanOrEqual(0)
    })

    it('should not go below zero', () => {
      const delta = 0.016
      let speed = 10
      
      // Brake for 5 seconds
      for (let i = 0; i < 300; i++) {
        speed = brake(speed, delta)
      }
      
      expect(speed).toBe(0)
    })
  })

  describe('steering', () => {
    it('should steer left (positive)', () => {
      const delta = 0.016
      let steering = 0
      
      for (let i = 0; i < 60; i++) {
        steering = steerLeft(steering, delta)
      }
      
      expect(steering).toBeGreaterThan(0)
      expect(steering).toBeLessThanOrEqual(1)
    })

    it('should steer right (negative)', () => {
      const delta = 0.016
      let steering = 0
      
      for (let i = 0; i < 60; i++) {
        steering = steerRight(steering, delta)
      }
      
      expect(steering).toBeLessThan(0)
      expect(steering).toBeGreaterThanOrEqual(-1)
    })

    it('should not exceed steering limits', () => {
      const delta = 0.016
      let steering = 0
      
      // Steer left to max
      for (let i = 0; i < 300; i++) {
        steering = steerLeft(steering, delta)
      }
      expect(steering).toBe(1)
      
      // Steer right to min
      for (let i = 0; i < 600; i++) {
        steering = steerRight(steering, delta)
      }
      expect(steering).toBe(-1)
    })
  })
})
