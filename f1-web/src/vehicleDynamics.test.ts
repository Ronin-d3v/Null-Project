import { describe, expect, it } from 'vitest'
import {
  getAxleSteeringAngles,
  getDrivetrainForce,
  getLimitedSlipDriveForces,
  getRoadSteeringAngle,
  getReverseDriveForce,
  WHEEL_LAYOUT,
} from './vehicleDynamics'

describe('vehicle dynamics', () => {
  it('keeps left and right wheel nodes on their physical sides', () => {
    expect(WHEEL_LAYOUT.map((wheel) => wheel.id)).toEqual(['FL', 'FR', 'RL', 'RR'])
    expect(WHEEL_LAYOUT[0].x).toBeLessThan(0)
    expect(WHEEL_LAYOUT[1].x).toBeGreaterThan(0)
    expect(WHEEL_LAYOUT[2].x).toBeLessThan(0)
    expect(WHEEL_LAYOUT[3].x).toBeGreaterThan(0)
    expect(WHEEL_LAYOUT[0].z).toBeLessThan(0)
    expect(WHEEL_LAYOUT[2].z).toBeGreaterThan(0)
  })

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

  it('limits reverse force and tapers it at the reverse speed cap', () => {
    expect(getReverseDriveForce(0, 0)).toBe(0)
    expect(getReverseDriveForce(0, 1)).toBe(-3500)
    expect(getReverseDriveForce(-12, 1)).toBe(0)
    expect(Math.abs(getReverseDriveForce(-10, 1))).toBeLessThan(
      Math.abs(getReverseDriveForce(-5, 1))
    )
  })

  it('applies Ackermann geometry to the inner and outer front wheels', () => {
    expect(getAxleSteeringAngles(0, 30)).toEqual({ left: 0, right: 0 })

    const leftTurn = getAxleSteeringAngles(0.6, 20)
    expect(leftTurn.left).toBeGreaterThan(leftTurn.right)
    expect(leftTurn.right).toBeGreaterThan(0)

    const rightTurn = getAxleSteeringAngles(-0.6, 20)
    expect(rightTurn.left).toBeLessThan(0)
    expect(rightTurn.right).toBeLessThan(0)
    expect(Math.abs(rightTurn.right)).toBeGreaterThan(Math.abs(rightTurn.left))
    expect(rightTurn.left).toBeCloseTo(-leftTurn.right)
    expect(rightTurn.right).toBeCloseTo(-leftTurn.left)
  })

  it('splits drive torque evenly on a straight and biases the outside rear wheel in a turn', () => {
    const straight = getLimitedSlipDriveForces({
      totalForce: 8000,
      steering: 0,
      throttle: 1,
      forwardSpeed: 30,
      leftLoad: 3000,
      rightLoad: 3000,
    })
    expect(straight).toEqual({ locking: 0, leftForce: 4000, rightForce: 4000 })

    const leftTurn = getLimitedSlipDriveForces({
      totalForce: 8000,
      steering: 0.6,
      throttle: 1,
      forwardSpeed: 30,
      leftLoad: 2200,
      rightLoad: 3400,
    })
    expect(leftTurn.locking).toBeGreaterThan(0)
    expect(leftTurn.rightForce).toBeGreaterThan(leftTurn.leftForce)
    expect(leftTurn.leftForce + leftTurn.rightForce).toBeCloseTo(8000)

    const rightTurn = getLimitedSlipDriveForces({
      totalForce: 8000,
      steering: -0.6,
      throttle: 1,
      forwardSpeed: 30,
      leftLoad: 3400,
      rightLoad: 2200,
    })
    expect(rightTurn.locking).toBeGreaterThan(0)
    expect(rightTurn.leftForce).toBeGreaterThan(rightTurn.rightForce)
    expect(rightTurn.leftForce + rightTurn.rightForce).toBeCloseTo(8000)
  })

  it('cuts differential drive force when the throttle is released', () => {
    expect(
      getLimitedSlipDriveForces({
        totalForce: 8000,
        steering: 0.6,
        throttle: 0,
        forwardSpeed: 30,
        leftLoad: 2200,
        rightLoad: 3400,
      })
    ).toEqual({ locking: 0, leftForce: 0, rightForce: 0 })
  })
})
