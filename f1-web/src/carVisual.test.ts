import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createCarVisual } from './carVisual'
import { getAxleSteeringAngles } from './vehicleDynamics'

function material(name: string): THREE.MeshStandardMaterial {
  const result = new THREE.MeshStandardMaterial()
  result.name = name
  return result
}

function makeCar(): THREE.Group {
  const model = new THREE.Group()
  const definitions = [
    ['WHEEL_LF_test', -0.8, 1.7, 'FL'],
    ['WHEEL_RF_test', 0.8, 1.7, 'FR'],
    ['WHEEL_LR_test', -0.8, -1.8, 'RL'],
    ['WHEEL_RR_test', 0.8, -1.8, 'RR'],
  ] as const
  for (const [name, x, z] of definitions) {
    const wheel = new THREE.Group()
    wheel.name = name
    wheel.position.set(x, 0.36, z)
    const tire = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 0.7), material('TIRE_TREAD'))
    tire.name = `${name}-tire`
    const disc = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.5), material('DISCS'))
    disc.name = `${name}-disc`
    wheel.add(tire, disc)
    model.add(wheel)
  }
  const steering = new THREE.Group()
  steering.name = 'steering_wheel_test'
  steering.position.set(0, 0.65, -0.4)
  const wheel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.17, 0.1), material('FERRARI_STEERINGWHEEL'))
  const display = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.01), material('GENERIC_LCD'))
  display.name = 'DISPLAY_DATA_test'
  steering.add(wheel, display)
  model.add(steering)
  return model
}

describe('car visual adapter', () => {
  it('creates steering and rolling pivots without rolling brake discs', () => {
    const visual = createCarVisual(makeCar())
    expect(visual.wheels).toHaveLength(4)
    const front = visual.wheels.find((wheel) => wheel.id === 'FL')
    const tire = front?.roll.getObjectByName('WHEEL_LF_test-tire')
    const disc = front?.yaw.getObjectByName('WHEEL_LF_test-disc')
    expect(tire).toBeDefined()
    expect(disc).toBeDefined()
    expect(disc?.parent).toBe(front?.yaw)

    visual.update(1, 10, 0.1)
    const axleSteering = getAxleSteeringAngles(1, 10)
    const outerFront = visual.wheels.find((wheel) => wheel.id === 'FR')
    expect(front?.yaw.rotation.y).toBeCloseTo(axleSteering.left)
    expect(outerFront?.yaw.rotation.y).toBeCloseTo(axleSteering.right)
    expect(axleSteering.left).toBeGreaterThan(axleSteering.right)
    expect(front?.roll.rotation.x).not.toBe(0)
    const pivot = visual.root.getObjectByName('steering-wheel-pivot')
    expect(pivot?.rotation.z).toBeCloseTo(-Math.PI)
    expect(pivot?.getObjectByName('DISPLAY_DATA_test')).toBeDefined()
    expect(visual.getRearWheelPositions()).toHaveLength(2)
    expect(visual.getCockpitPosition().every(Number.isFinite)).toBe(true)
  })

  it('returns to neutral steering and stops wheel spin at zero speed', () => {
    const visual = createCarVisual(makeCar())
    visual.update(-1, 20, 0.1)
    const rollingAngles = visual.wheels.map((wheel) => wheel.roll.rotation.x)
    visual.update(0, 0, 0.1)
    for (const [index, wheel] of visual.wheels.entries()) {
      expect(wheel.yaw.rotation.y).toBe(0)
      expect(wheel.roll.rotation.x).toBe(rollingAngles[index])
    }
    expect(visual.root.getObjectByName('steering-wheel-pivot')?.rotation.z).toBe(0)
  })

  it('turns the visual front wheels in the physical steering direction', () => {
    const visual = createCarVisual(makeCar())
    const front = visual.wheels.find((wheel) => wheel.id === 'FL')
    visual.update(1, 0, 0)
    visual.root.updateMatrixWorld(true)
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(
      front?.yaw.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion()
    )
    expect(forward.x).toBeLessThan(0)
  })

  it('adds a pilot with steering-linked arms and camera visibility', () => {
    const visual = createCarVisual(makeCar())
    const arms = visual.driver.root.children.filter(
      (child): child is THREE.Mesh =>
        child instanceof THREE.Mesh && child.geometry instanceof THREE.CylinderGeometry
    )
    expect(arms).toHaveLength(2)
    const initialPositions = arms.map((arm) => arm.position.clone())
    visual.update(1, 0, 0)
    arms.forEach((arm, index) => {
      expect(arm.position.distanceTo(initialPositions[index])).toBeGreaterThan(0)
    })
    visual.setDriverVisible(false)
    expect(visual.driver.root.visible).toBe(false)
    visual.setDriverVisible(true)
    expect(visual.driver.root.visible).toBe(true)
  })

  it('uses physical wheel-node steering, rotation and suspension travel', () => {
    const visual = createCarVisual(makeCar())
    const front = visual.wheels.find((wheel) => wheel.id === 'FL')
    visual.update(1, 10, 0, [
      {
        id: 'FL',
        steering: 0.2,
        rotation: 2,
        suspensionOffset: 0.05,
        contact: true,
        normalLoad: 1800,
        longitudinalForce: 500,
        lateralForce: -300,
      },
    ])
    expect(front?.yaw.rotation.y).toBeCloseTo(0.2)
    expect(front?.roll.rotation.x).toBeCloseTo(-2)
    expect(front?.yaw.position.y).toBeCloseTo((front?.baseY ?? 0) + 0.05)
  })
})
