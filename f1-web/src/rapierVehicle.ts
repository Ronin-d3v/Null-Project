import RAPIER from '@dimforge/rapier3d-compat'
import type {
  DynamicRayCastVehicleController,
  RigidBody,
  World,
} from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { getAerodynamicForces } from './aero'
import { clamp, normalizeAngle } from './controlMath'
import type { Vec3 } from './camera'
import { PIT_LANE_SIDE, getPitLaneLayout } from './pitLane'
import {
  getRacelineCollisionMeshes,
  getRacelineSolidCollisionMeshes,
  normalizeRacelineMeshName,
} from './racelineScene'
import { TRACK_WALL_OFFSET } from './track'
import type { TrackFrame, TrackPath } from './track'
import {
  WHEEL_LAYOUT,
  WHEEL_RADIUS,
  WHEEL_SUSPENSION_REST_LENGTH,
  getAxleSteeringAngles,
  getDrivetrainForce,
  getLimitedSlipDriveForces,
  getReverseDriveForce,
} from './vehicleDynamics'
import type { DifferentialState, WheelNodeState } from './vehicleDynamics'

const FIXED_STEP = 1 / 60
const CHASSIS_MASS = 800
const BRAKE_IMPULSE = 80
const WHEEL_FRICTION_SLIP = 3
const SUSPENSION_DAMPING = 10
const STANDSTILL_SPEED = 0.35
const REVERSE_DELAY = 0.75
const REVERSE_RAMP = 0.35
const CORNERING_ACCELERATION = 35
const ANGULAR_DAMPING = 1.5
const REAR_LEFT_INDEX = WHEEL_LAYOUT.findIndex((wheel) => wheel.id === 'RL')
const REAR_RIGHT_INDEX = WHEEL_LAYOUT.findIndex((wheel) => wheel.id === 'RR')

export interface VehicleInput {
  steering: number
  throttle: number
  brake: number
}

export interface VehicleQuaternion {
  x: number
  y: number
  z: number
  w: number
}

export interface VehiclePose {
  position: Vec3
  rotation: number
  quaternion: VehicleQuaternion
  speed: number
  velocity: Vec3
  lateralSlip: number
}

export interface TrimeshData {
  vertices: Float32Array
  indices: Uint32Array
}

export function getTrimeshData(object: THREE.Object3D): TrimeshData | null {
  object.updateWorldMatrix(true, true)
  const vertices: number[] = []
  const indices: number[] = []
  const vertex = new THREE.Vector3()
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    const geometry = child.geometry
    const position = geometry.getAttribute('position')
    if (!position || position.count === 0) return
    const offset = vertices.length / 3
    for (let index = 0; index < position.count; index += 1) {
      vertex.fromBufferAttribute(position, index).applyMatrix4(child.matrixWorld)
      vertices.push(vertex.x, vertex.y, vertex.z)
    }
    if (geometry.index) {
      for (let index = 0; index < geometry.index.count; index += 1) {
        indices.push(offset + geometry.index.getX(index))
      }
    } else {
      for (let index = 0; index < position.count; index += 1) {
        indices.push(offset + index)
      }
    }
  })
  if (vertices.length === 0 || indices.length === 0) return null
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
  }
}

export function quaternionFromYaw(yaw: number): VehicleQuaternion {
  return {
    x: 0,
    y: Math.sin(yaw / 2),
    z: 0,
    w: Math.cos(yaw / 2),
  }
}

export class RapierVehicle {
  private readonly world: World
  private readonly body: RigidBody
  private readonly controller: DynamicRayCastVehicleController
  private readonly drivableColliders = new Set<number>()
  private accumulator = 0
  private differential: DifferentialState = {
    locking: 0,
    leftForce: 0,
    rightForce: 0,
  }
  private brakeHoldTime = 0
  private reverseEngaged = false
  private previousYaw: number | null = null
  private externalHold = false

  private constructor(
    world: World,
    body: RigidBody,
    controller: DynamicRayCastVehicleController
  ) {
    this.world = world
    this.body = body
    this.controller = controller
  }

  static async create(trackPath: TrackPath, road: THREE.Mesh): Promise<RapierVehicle> {
    const vehicle = await RapierVehicle.createBase(trackPath)
    vehicle.addEnvironment(trackPath, road)
    return vehicle
  }

  static async createFromScene(
    trackPath: TrackPath,
    scene: THREE.Object3D
  ): Promise<RapierVehicle> {
    const vehicle = await RapierVehicle.createBase(trackPath)
    vehicle.addSceneEnvironment(scene)
    return vehicle
  }

  private static async createBase(trackPath: TrackPath): Promise<RapierVehicle> {
    await RAPIER.init()
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    world.timestep = FIXED_STEP
    const start = trackPath.getStartPose()
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(start.position[0], start.position[1], start.position[2])
        .setRotation(quaternionFromYaw(start.rotation))
        .setCcdEnabled(true)
        .setAngularDamping(ANGULAR_DAMPING)
    )
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(1, 0.35, 3)
        .setTranslation(0, 0.55, 0)
        .setMass(CHASSIS_MASS)
        .setFriction(0.8),
      body
    )

    const controller = world.createVehicleController(body)
    controller.indexUpAxis = 1
    controller.setIndexForwardAxis = 2
    for (const wheel of WHEEL_LAYOUT) {
      controller.addWheel(
        { x: wheel.x, y: wheel.y, z: wheel.z },
        { x: 0, y: -1, z: 0 },
        { x: 1, y: 0, z: 0 },
        WHEEL_SUSPENSION_REST_LENGTH,
        WHEEL_RADIUS
      )
    }
    for (let index = 0; index < WHEEL_LAYOUT.length; index += 1) {
      controller.setWheelFrictionSlip(index, WHEEL_FRICTION_SLIP)
      controller.setWheelSideFrictionStiffness(index, 1)
      controller.setWheelSuspensionStiffness(index, 30)
      controller.setWheelSuspensionCompression(index, SUSPENSION_DAMPING)
      controller.setWheelSuspensionRelaxation(index, SUSPENSION_DAMPING)
      controller.setWheelMaxSuspensionForce(index, 100000)
    }

    return new RapierVehicle(world, body, controller)
  }

  addObstacle(object: THREE.Object3D): void {
    const data = getTrimeshData(object)
    if (!data) return
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    this.world.createCollider(
      RAPIER.ColliderDesc.trimesh(data.vertices, data.indices)
        .setFriction(0.7)
        .setRestitution(0.1),
      body
    )
  }

  setExternalHold(active: boolean): void {
    this.externalHold = active
  }

  update(input: VehicleInput, delta: number): void {
    this.accumulator += Math.min(delta, 0.1)
    while (this.accumulator >= FIXED_STEP) {
      this.step(input)
      this.accumulator -= FIXED_STEP
    }
  }

  getPose(): VehiclePose {
    const position = this.body.translation()
    const rotation = this.body.rotation()
    const velocity = this.body.linvel()
    const yaw = this.getYaw(rotation)
    const forwardX = -Math.sin(yaw)
    const forwardZ = -Math.cos(yaw)
    const rightX = Math.cos(yaw)
    const rightZ = -Math.sin(yaw)
    const speed = velocity.x * forwardX + velocity.z * forwardZ
    const lateral = velocity.x * rightX + velocity.z * rightZ
    return {
      position: [position.x, position.y, position.z],
      rotation: yaw,
      quaternion: { ...rotation },
      speed,
      velocity: [velocity.x, velocity.y, velocity.z],
      lateralSlip: Math.min(Math.abs(lateral) / 18, 1),
    }
  }

  getWheelStates(): WheelNodeState[] {
    return WHEEL_LAYOUT.map((wheel, index) => {
      const restLength =
        this.controller.wheelSuspensionRestLength(index) ??
        WHEEL_SUSPENSION_REST_LENGTH
      const suspensionLength =
        this.controller.wheelSuspensionLength(index) ?? restLength
      return {
        id: wheel.id,
        steering: this.controller.wheelSteering(index) ?? 0,
        rotation: this.controller.wheelRotation(index) ?? 0,
        suspensionOffset: restLength - suspensionLength,
        contact: this.controller.wheelIsInContact(index),
        normalLoad: this.controller.wheelSuspensionForce(index) ?? 0,
        longitudinalForce:
          (this.controller.wheelForwardImpulse(index) ?? 0) / FIXED_STEP,
        lateralForce: (this.controller.wheelSideImpulse(index) ?? 0) / FIXED_STEP,
      }
    })
  }

  getDifferentialState(): DifferentialState {
    return { ...this.differential }
  }

  reset(pose: { position: Vec3; rotation: number }): void {
    this.body.setTranslation(
      { x: pose.position[0], y: pose.position[1], z: pose.position[2] },
      true
    )
    this.body.setRotation(quaternionFromYaw(pose.rotation), true)
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    this.body.resetForces(false)
    this.body.resetTorques(false)
    this.differential = { locking: 0, leftForce: 0, rightForce: 0 }
    this.brakeHoldTime = 0
    this.reverseEngaged = false
    this.previousYaw = null
    this.externalHold = false
    this.accumulator = 0
  }

  private addSceneEnvironment(scene: THREE.Object3D): void {
    const meshes = getRacelineCollisionMeshes(scene)
    if (meshes.length === 0) throw new Error('Raceline scene has no collision meshes')
    const staticBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    let colliderCount = 0
    for (const mesh of meshes) {
      const data = getTrimeshData(mesh)
      if (!data) continue
      const names = [mesh.name, mesh.geometry.name].map(normalizeRacelineMeshName)
      const isBarrier = names.some(
        (name) => name.startsWith('barrier') || name.startsWith('tyrebarrier')
      )
      const collider = this.world.createCollider(
        RAPIER.ColliderDesc.trimesh(data.vertices, data.indices)
          .setFriction(isBarrier ? 0.45 : 0.9)
          .setRestitution(isBarrier ? 0.2 : 0.05),
        staticBody
      )
      if (!isBarrier) this.drivableColliders.add(collider.handle)
      colliderCount += 1
    }
    if (colliderCount === 0) throw new Error('Raceline collision meshes are empty')

    for (const mesh of getRacelineSolidCollisionMeshes(scene)) {
      const data = getTrimeshData(mesh)
      if (!data) continue
      this.world.createCollider(
        RAPIER.ColliderDesc.trimesh(data.vertices, data.indices)
          .setFriction(0.65)
          .setRestitution(0.1),
        staticBody
      )
    }
  }

  private addEnvironment(trackPath: TrackPath, road: THREE.Mesh): void {
    const staticBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    const ground = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(3000, 0.1, 3000)
        .setTranslation(0, -0.1, 0)
        .setFriction(0.65),
      staticBody
    )
    this.drivableColliders.add(ground.handle)

    const geometry = road.geometry
    const position = geometry.getAttribute('position')
    if (!geometry.index) throw new Error('Track road must have indices')
    const roadCollider = this.world.createCollider(
      RAPIER.ColliderDesc.trimesh(
        new Float32Array(position.array),
        new Uint32Array(geometry.index.array)
      ).setFriction(1),
      staticBody
    )
    this.drivableColliders.add(roadCollider.handle)

    const frames = trackPath.getFrames()
    const pitLane = getPitLaneLayout(trackPath)
    const pitOpenings = new Set(pitLane.entrySegments)
    for (let index = 0; index < frames.length; index += 1) {
      const start = frames[index]
      const end = frames[(index + 1) % frames.length]
      for (const side of [-1, 1]) {
        if (side === PIT_LANE_SIDE && pitOpenings.has(index)) continue
        this.addWallCollider(
          staticBody,
          start,
          end,
          side * (trackPath.data.width / 2 + TRACK_WALL_OFFSET),
          0.45,
          0.45,
          0.4,
          0.25
        )
      }
    }
    for (const index of pitLane.wallSegments) {
      this.addWallCollider(
        staticBody,
        frames[index],
        frames[(index + 1) % frames.length],
        PIT_LANE_SIDE * (trackPath.data.width / 2 + 3.5),
        0.3,
        0.35,
        0.5,
        0.1
      )
    }
  }

  private addWallCollider(
    staticBody: RigidBody,
    start: TrackFrame,
    end: TrackFrame,
    offset: number,
    halfHeight: number,
    centerY: number,
    friction: number,
    restitution: number
  ): void {
    const dx = end.x - start.x
    const dz = end.z - start.z
    const length = Math.hypot(dx, dz)
    if (length === 0) return
    const normalX = -dz / length
    const normalZ = dx / length
    const middleX = (start.x + end.x) / 2 + normalX * offset
    const middleZ = (start.z + end.z) / 2 + normalZ * offset
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(length / 2, halfHeight, 0.12)
        .setTranslation(middleX, centerY, middleZ)
        .setRotation(quaternionFromYaw(Math.atan2(-dz, dx)))
        .setFriction(friction)
        .setRestitution(restitution),
      staticBody
    )
  }

  private step(input: VehicleInput): void {
    const forwardSpeed = this.getForwardSpeed()
    const brake = this.externalHold ? 1 : clamp(input.brake, 0, 1)
    const throttleInput = this.externalHold ? 0 : clamp(input.throttle, 0, 1)
    const atStandstill = Math.abs(forwardSpeed) <= STANDSTILL_SPEED
    const reverseCancelled = this.externalHold || brake === 0 || throttleInput > 0
    if (reverseCancelled) {
      this.brakeHoldTime = 0
      this.reverseEngaged = false
    } else if (atStandstill || this.brakeHoldTime > 0) {
      this.brakeHoldTime += FIXED_STEP
      if (this.brakeHoldTime >= REVERSE_DELAY) this.reverseEngaged = true
    } else {
      this.reverseEngaged = false
    }

    const reverse = this.reverseEngaged && brake > 0 && throttleInput === 0
    const reverseBlend = reverse
      ? clamp((this.brakeHoldTime - REVERSE_DELAY) / REVERSE_RAMP, 0, 1)
      : 0
    const throttle = reverse || brake > 0 ? 0 : throttleInput
    const engineForce = reverse ? 0 : getDrivetrainForce(forwardSpeed, throttle)
    const axleSteering = getAxleSteeringAngles(input.steering, forwardSpeed)
    const leftLoad = this.controller.wheelSuspensionForce(REAR_LEFT_INDEX) ?? 0
    const rightLoad = this.controller.wheelSuspensionForce(REAR_RIGHT_INDEX) ?? 0
    if (reverse) {
      const reverseForce = getReverseDriveForce(forwardSpeed, brake) * reverseBlend
      this.differential = {
        locking: 0,
        leftForce: reverseForce / 2,
        rightForce: reverseForce / 2,
      }
    } else {
      this.differential = getLimitedSlipDriveForces({
        totalForce: engineForce,
        steering: input.steering,
        throttle,
        forwardSpeed,
        leftLoad,
        rightLoad,
      })
    }
    this.controller.setWheelSteering(0, axleSteering.left)
    this.controller.setWheelSteering(1, axleSteering.right)
    this.controller.setWheelSteering(2, 0)
    this.controller.setWheelSteering(3, 0)
    this.controller.setWheelEngineForce(REAR_LEFT_INDEX, this.differential.leftForce)
    this.controller.setWheelEngineForce(REAR_RIGHT_INDEX, this.differential.rightForce)
    const wheelBrake = brake * BRAKE_IMPULSE * (reverse ? 1 - reverseBlend : 1)
    for (let index = 0; index < 4; index += 1) {
      this.controller.setWheelBrake(index, wheelBrake)
    }

    const velocity = this.body.linvel()
    const yaw = this.getYaw(this.body.rotation())
    const yawRate = this.previousYaw === null
      ? 0
      : normalizeAngle(yaw - this.previousYaw) / FIXED_STEP
    this.previousYaw = yaw
    const cornering = clamp(
      Math.abs(forwardSpeed * yawRate) / CORNERING_ACCELERATION,
      0,
      1
    )
    const aerodynamicForce = getAerodynamicForces(
      [velocity.x, velocity.y, velocity.z],
      cornering
    )
    this.body.resetForces(false)
    if (aerodynamicForce.x !== 0 || aerodynamicForce.z !== 0) {
      this.body.addForce(
        { x: aerodynamicForce.x, y: 0, z: aerodynamicForce.z },
        true
      )
    }
    this.addDownforce(-aerodynamicForce.y)
    this.controller.updateVehicle(FIXED_STEP, undefined, undefined, (collider) =>
      this.drivableColliders.has(collider.handle)
    )
    this.world.step()
  }

  private addDownforce(downforce: number): void {
    if (downforce <= 0) return
    this.body.addForce({ x: 0, y: -downforce, z: 0 }, true)
  }

  private getForwardSpeed(): number {
    const velocity = this.body.linvel()
    const yaw = this.getYaw(this.body.rotation())
    return velocity.x * -Math.sin(yaw) + velocity.z * -Math.cos(yaw)
  }

  private getYaw(rotation: VehicleQuaternion): number {
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(
      new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w)
    )
    return Math.atan2(-forward.x, -forward.z)
  }
}
