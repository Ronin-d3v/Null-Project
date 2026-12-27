import { describe, expect, it } from 'vitest'
import { SmokeParticlePool, SmokeSystem } from './smoke'

describe('tire smoke', () => {
  it('moves, rises and expires particles', () => {
    const pool = new SmokeParticlePool(2)
    pool.emit([1, 0.2, 2], [2, 0, 0], 0.2, 0.3)
    pool.update(0.1)
    const particle = pool.particles[0]
    expect(particle.position[0]).toBeGreaterThan(1)
    expect(particle.velocity[1]).toBeGreaterThan(0)
    expect(particle.life).toBeCloseTo(0.1)
    pool.update(0.1)
    expect(particle.life).toBe(0)
    expect(pool.activeCount).toBe(0)
    expect(particle.position[1]).toBe(-1000)
  })

  it('reuses a fixed pool instead of growing without bound', () => {
    const pool = new SmokeParticlePool(2)
    pool.emit([0, 0, 0], [0, 0, 0])
    pool.emit([1, 0, 0], [0, 0, 0])
    pool.emit([2, 0, 0], [0, 0, 0])
    expect(pool.particles).toHaveLength(2)
    expect(pool.activeCount).toBe(2)
    expect(pool.particles[0].position[0]).toBe(2)
  })

  it('updates GPU attributes with fading alpha', () => {
    const smoke = new SmokeSystem(2)
    smoke.emit([0, 0.2, 0], [0, 0, 0], 1, 0.4)
    expect(smoke.points.geometry.getAttribute('alpha').getX(0)).toBeCloseTo(0.42)
    smoke.update(0.5)
    expect(smoke.points.geometry.getAttribute('alpha').getX(0)).toBeLessThan(0.42)
    expect(smoke.points.geometry.getAttribute('position').getY(0)).toBeGreaterThan(0.2)
  })
})
