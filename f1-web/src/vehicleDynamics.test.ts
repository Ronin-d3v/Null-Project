import { describe, expect, it } from 'vitest'
import { getDrivetrainForce, getRoadSteeringAngle } from './vehicleDynamics'

describe('vehicle dynamics', () => {
  it('reduces steering angle with speed without reversing its direction', () => {
    expect(getRoadSteeringAngle(1, 0)).toBeCloseTo(0.45)
    expect(getRoadSteeringAngle(-1, 0)).toBeCloseTo(-0.45)
    expect(getRoadSteeringAngle(1, 100)).toBeCloseTo(0.18)
    expect(getRoadSteeringAngle(2, 0)).toBeCloseTo(0.45)
  })

  it('limits launch traction and tapers power near maximum speed', () => {
    expect(getDrivetrainForce(0, 1)).toBe(10_000)
    expect(getDrivetrainForce(60, 1)).toBe(10_000)
    expect(getDrivetrainForce(80, 1)).toBeLessThan(getDrivetrainForce(60, 1))
    expect(getDrivetrainForce(100, 1)).toBe(0)
  })

  it('scales drive force with throttle and cuts it when released', () => {
    expect(getDrivetrainForce(50, 0)).toBe(0)
    expect(getDrivetrainForce(50, 0.5)).toBeCloseTo(getDrivetrainForce(50, 1) / 2)
  })
})
