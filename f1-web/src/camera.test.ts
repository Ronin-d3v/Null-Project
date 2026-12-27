import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { getCameraPose, getCockpitCameraPose } from './camera'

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

  it('keeps the cockpit eye point fixed while looking down the track', () => {
    const pose = getCockpitCameraPose([0.2, 0.8, -0.1], 0)
    expect(pose.position).toEqual([0.2, 0.8, -0.1])
    expect(pose.target[2]).toBeLessThan(pose.position[2])
    expect(pose.target[1]).toBeLessThan(pose.position[1])
  })

  it('tilts the cockpit view with the vehicle orientation', () => {
    const orientation = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      0.2
    )
    const pose = getCockpitCameraPose([0, 1, 0], 0, orientation)
    expect(pose.target[1]).toBeGreaterThan(pose.position[1])
  })
})
