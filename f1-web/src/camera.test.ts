import { describe, expect, it } from 'vitest'
import { getCameraPose } from './camera'

describe('camera poses', () => {
  it('puts the onboard camera above the car and looking forward', () => {
    const pose = getCameraPose([0, 1, 0], 0, 'onboard')
    expect(pose.position[1]).toBeGreaterThan(1)
    expect(pose.target[2]).toBeLessThan(pose.position[2])
  })

  it('follows the car forward axis after rotation', () => {
    const pose = getCameraPose([0, 1, 0], -Math.PI / 2, 'onboard')
    expect(pose.target[0]).toBeGreaterThan(pose.position[0])
  })

  it('puts the chase camera behind the car', () => {
    const pose = getCameraPose([0, 1, 0], 0, 'chase')
    expect(pose.position[2]).toBeGreaterThan(0)
    expect(pose.target[2]).toBeLessThan(0)
  })
})
