import * as THREE from 'three'
import { PIT_LANE_SIDE, getPitLaneLayout } from './pitLane'
import type { TrackPath } from './track'
import type { VehiclePose } from './rapierVehicle'

const DURATION = 2.4
const PIT_LANE_OFFSET = 7
const PIT_LANE_HALF_WIDTH = 3
const STOP_SPEED = 0.8

interface CrewMember {
  root: THREE.Group
  leftArm: THREE.Mesh
  rightArm: THREE.Mesh
  leftLeg: THREE.Mesh
  rightLeg: THREE.Mesh
  gun: THREE.Mesh | null
  service: THREE.Vector3
  outward: THREE.Vector3
  phase: number
}

interface WheelProxy {
  mesh: THREE.Mesh
  base: THREE.Vector3
  outward: THREE.Vector3
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}

function smoothstep(start: number, end: number, value: number): number {
  const t = clamp01((value - start) / (end - start))
  return t * t * (3 - 2 * t)
}

function material(color: number, roughness = 0.8): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness })
}

function part(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: readonly [number, number, number]
): THREE.Mesh {
  const result = new THREE.Mesh(geometry, material)
  result.position.set(...position)
  result.castShadow = true
  result.receiveShadow = true
  return result
}

function createCrewMember(
  service: THREE.Vector3,
  color: number,
  phase: number,
  withGun: boolean
): CrewMember {
  const root = new THREE.Group()
  root.position.copy(service)
  root.rotation.y = Math.atan2(service.x, service.z)
  const suit = material(color)
  const dark = material(0x20252c)
  const skin = material(0x8d5a3c)
  root.add(
    part(new THREE.CapsuleGeometry(0.18, 0.5, 4, 8), suit, [0, 1, 0]),
    part(new THREE.SphereGeometry(0.14, 12, 10), skin, [0, 1.58, 0]),
    part(new THREE.SphereGeometry(0.145, 12, 10), dark, [0, 1.64, 0.025])
  )
  const leftArm = part(new THREE.CylinderGeometry(0.05, 0.05, 0.68, 8), suit, [-0.23, 1.12, 0])
  const rightArm = part(new THREE.CylinderGeometry(0.05, 0.05, 0.68, 8), suit, [0.23, 1.12, 0])
  const leftLeg = part(new THREE.CylinderGeometry(0.065, 0.065, 0.72, 8), dark, [-0.11, 0.36, 0])
  const rightLeg = part(new THREE.CylinderGeometry(0.065, 0.065, 0.72, 8), dark, [0.11, 0.36, 0])
  root.add(leftArm, rightArm, leftLeg, rightLeg)
  const gun = withGun
    ? part(new THREE.BoxGeometry(0.14, 0.14, 0.38), dark, [0.25, 1.02, -0.2])
    : null
  if (gun) root.add(gun)
  const outward = new THREE.Vector3(service.x, 0, service.z)
  if (outward.lengthSq() < 0.01) outward.set(0, 0, 1)
  outward.normalize()
  return { root, leftArm, rightArm, leftLeg, rightLeg, gun, service, outward, phase }
}

function createWheelProxy(position: THREE.Vector3): WheelProxy {
  const mesh = part(new THREE.CylinderGeometry(0.36, 0.36, 0.25, 16), material(0x15171a, 0.95), [0, 0, 0])
  mesh.rotation.z = Math.PI / 2
  mesh.position.copy(position)
  const outward = new THREE.Vector3(position.x, 0, position.z)
  if (outward.lengthSq() < 0.01) outward.set(0, 0, 1)
  outward.normalize()
  return { mesh, base: position.clone(), outward }
}

export class PitStopSystem {
  readonly group = new THREE.Group()
  private readonly path: TrackPath
  private readonly pitSegments: ReadonlySet<number>
  private readonly pitOffset: number
  private readonly crew: CrewMember[] = []
  private readonly oldWheels: WheelProxy[] = []
  private readonly newWheels: WheelProxy[] = []
  private state: 'idle' | 'active' | 'completed' = 'idle'
  private time = 0

  constructor(scene: THREE.Scene, path: TrackPath) {
    this.path = path
    this.group.name = 'pit-stop'
    this.group.visible = false
    const layout = getPitLaneLayout(path)
    this.pitSegments = new Set(layout.segments)
    this.pitOffset = PIT_LANE_SIDE * (path.data.width / 2 + PIT_LANE_OFFSET)
    const definitions = [
      { position: [0, 0, -2.5], color: 0xe0a72e, gun: false },
      { position: [0, 0, 2.6], color: 0xe0a72e, gun: false },
      { position: [-1.35, 0, -1.75], color: 0xd7193f, gun: true },
      { position: [1.35, 0, -1.75], color: 0xd7193f, gun: true },
      { position: [-1.35, 0, 1.85], color: 0x287fc1, gun: true },
      { position: [1.35, 0, 1.85], color: 0x287fc1, gun: true },
    ] as const
    definitions.forEach((definition, index) => {
      const member = createCrewMember(
        new THREE.Vector3(...definition.position),
        definition.color,
        index * 0.7,
        definition.gun
      )
      this.crew.push(member)
      this.group.add(member.root)
    })
    const wheelPositions = [
      new THREE.Vector3(-0.8, 0.36, -1.75),
      new THREE.Vector3(0.8, 0.36, -1.75),
      new THREE.Vector3(-0.8, 0.36, 1.85),
      new THREE.Vector3(0.8, 0.36, 1.85),
    ]
    for (const position of wheelPositions) {
      const oldWheel = createWheelProxy(position)
      const newWheel = createWheelProxy(position)
      oldWheel.mesh.visible = false
      newWheel.mesh.visible = false
      this.oldWheels.push(oldWheel)
      this.newWheels.push(newWheel)
      this.group.add(oldWheel.mesh, newWheel.mesh)
    }
    scene.add(this.group)
  }

  get active(): boolean {
    return this.state === 'active'
  }

  get carLift(): number {
    if (this.time < 0.2 || this.time > 2.1) return 0
    if (this.time < 0.45) return ((this.time - 0.2) / 0.25) * 0.12
    if (this.time < 1.8) return 0.12
    return 0.12 * (1 - (this.time - 1.8) / 0.3)
  }

  get wheelsHidden(): boolean {
    return this.time > 0.3 && this.time < 1.3
  }

  cancel(): void {
    this.state = 'idle'
    this.time = 0
    this.group.visible = false
  }

  update(delta: number, pose: VehiclePose): void {
    const inPitLane = this.isInPitLane(pose)
    if (this.state === 'completed') {
      if (!inPitLane || Math.abs(pose.speed) > 2) this.state = 'idle'
      else return
    }
    if (this.state === 'idle') {
      if (!inPitLane || Math.abs(pose.speed) >= STOP_SPEED) return
      this.start(pose)
    }
    if (this.state !== 'active') return
    this.time = Math.min(DURATION, this.time + Math.max(0, delta))
    this.updateVisual()
    if (this.time >= DURATION) {
      this.state = 'completed'
      this.group.visible = false
    }
  }

  private start(pose: VehiclePose): void {
    this.state = 'active'
    this.time = 0
    this.group.position.set(pose.position[0], pose.position[1], pose.position[2])
    this.group.rotation.y = pose.rotation
    this.group.visible = true
    this.updateVisual()
  }

  private isInPitLane(pose: VehiclePose): boolean {
    const projection = this.path.project(pose.position)
    const frameCount = this.path.getFrames().length
    let nearPitSegment = false
    for (const index of this.pitSegments) {
      const directDistance = Math.abs(projection.segmentIndex - index)
      if (Math.min(directDistance, frameCount - directDistance) <= 2) {
        nearPitSegment = true
        break
      }
    }
    if (!nearPitSegment) return false
    return Math.abs(projection.lateral - this.pitOffset) <= PIT_LANE_HALF_WIDTH
  }

  private updateVisual(): void {
    const approach = smoothstep(0, 0.22, this.time)
    const departure = smoothstep(1.85, 2.35, this.time)
    const action = this.time > 0.25 && this.time < 1.35
      ? Math.sin((this.time - 0.25) * Math.PI * 12)
      : 0
    for (const member of this.crew) {
      const offset = (1 - approach) * 0.65 + departure * 0.8
      member.root.position.copy(member.service).addScaledVector(member.outward, offset)
      member.leftArm.rotation.x = action * 0.65
      member.rightArm.rotation.x = -action * 0.65
      member.leftLeg.rotation.x = Math.sin(this.time * Math.PI * 8 + member.phase) * 0.22 * (1 - approach + departure)
      member.rightLeg.rotation.x = -member.leftLeg.rotation.x
      if (member.gun) member.gun.rotation.x = action * 0.4
    }
    const oldProgress = clamp01((this.time - 0.25) / 0.45)
    const newProgress = clamp01((this.time - 0.75) / 0.45)
    for (const wheel of this.oldWheels) {
      wheel.mesh.visible = this.time >= 0.25 && this.time < 0.75
      wheel.mesh.position.copy(wheel.base).addScaledVector(wheel.outward, oldProgress * 0.75)
    }
    for (const wheel of this.newWheels) {
      wheel.mesh.visible = this.time >= 0.75 && this.time < 1.25
      wheel.mesh.position.copy(wheel.base).addScaledVector(wheel.outward, (1 - newProgress) * 0.75)
    }
  }
}
