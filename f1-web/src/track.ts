import * as THREE from 'three'
import { clamp } from './controlMath'
import { PIT_LANE_SIDE, getPitLaneLayout } from './pitLane'
import type { Vec3 } from './camera'

export const TRACK_WALL_OFFSET = 1.1

export interface TrackData {
  name: string
  width: number
  length: number
  points: [number, number][]
  elevationMetres?: number[]
}

export interface TrackFrame {
  x: number
  y: number
  z: number
  tangentX: number
  tangentZ: number
  normalX: number
  normalZ: number
}

export interface TrackProjection {
  segmentIndex: number
  progress: number
  lateral: number
  distance: number
  normalX: number
  normalZ: number
  tangentX: number
  tangentZ: number
}

export interface TrackCollision {
  normalX: number
  normalZ: number
  penetration: number
  distance: number
}

export class TrackPath {
  readonly data: TrackData
  private readonly frames: TrackFrame[]
  private readonly cumulative: number[]
  private readonly totalLength: number

  constructor(data: TrackData) {
    if (data.points.length < 3) throw new Error('Track needs at least three points')
    const points = [...data.points]
    const elevations = points.map((_, index) => data.elevationMetres?.[index] ?? 0)
    const first = points[0]
    const last = points[points.length - 1]
    if (first[0] === last[0] && first[1] === last[1]) {
      points.pop()
      elevations.pop()
    }
    this.data = { ...data, points }
    this.frames = points.map((point, index) => {
      const previous = points[(index - 1 + points.length) % points.length]
      const next = points[(index + 1) % points.length]
      const tangentLength = Math.hypot(next[0] - previous[0], next[1] - previous[1]) || 1
      const tangentX = (next[0] - previous[0]) / tangentLength
      const tangentZ = (next[1] - previous[1]) / tangentLength
      return {
        x: point[0],
        y: elevations[index] ?? 0,
        z: point[1],
        tangentX,
        tangentZ,
        normalX: -tangentZ,
        normalZ: tangentX,
      }
    })
    const cumulative = [0]
    for (let index = 0; index < this.frames.length; index += 1) {
      const start = this.frames[index]
      const end = this.frames[(index + 1) % this.frames.length]
      cumulative.push(cumulative[index] + Math.hypot(end.x - start.x, end.z - start.z))
    }
    this.cumulative = cumulative
    this.totalLength = cumulative[cumulative.length - 1]
  }

  getFrames(): readonly TrackFrame[] {
    return this.frames
  }

  getTotalLength(): number {
    return this.totalLength
  }

  getStartPose(): { position: Vec3; rotation: number } {
    const frame = this.frames[0]
    const next = this.frames[1]
    const dx = next.x - frame.x
    const dz = next.z - frame.z
    const length = Math.hypot(dx, dz) || 1
    return {
      position: [frame.x, frame.y + 0.06, frame.z],
      rotation: Math.atan2(-dx / length, -dz / length),
    }
  }

  project(position: readonly number[]): TrackProjection {
    const x = position[0]
    const z = position[2]
    let best: TrackProjection | null = null
    let bestDistance = Number.POSITIVE_INFINITY

    for (let index = 0; index < this.frames.length; index += 1) {
      const start = this.frames[index]
      const end = this.frames[(index + 1) % this.frames.length]
      const dx = end.x - start.x
      const dz = end.z - start.z
      const lengthSquared = dx * dx + dz * dz
      if (lengthSquared === 0) continue
      const length = Math.sqrt(lengthSquared)
      const tangentX = dx / length
      const tangentZ = dz / length
      const normalX = -tangentZ
      const normalZ = tangentX
      const t = clamp(((x - start.x) * dx + (z - start.z) * dz) / lengthSquared, 0, 1)
      const centerX = start.x + dx * t
      const centerZ = start.z + dz * t
      const offsetX = x - centerX
      const offsetZ = z - centerZ
      const distanceSquared = offsetX * offsetX + offsetZ * offsetZ
      if (distanceSquared < bestDistance) {
        bestDistance = distanceSquared
        best = {
          segmentIndex: index,
          progress: this.cumulative[index] + t * length,
          lateral: offsetX * normalX + offsetZ * normalZ,
          distance: Math.sqrt(distanceSquared),
          normalX,
          normalZ,
          tangentX,
          tangentZ,
        }
      }
    }

    if (!best) throw new Error('Track has no valid segments')
    return best
  }

  getCollision(position: readonly number[], radius: number): TrackCollision | null {
    const projection = this.project(position)
    const limit = this.data.width / 2 + TRACK_WALL_OFFSET - radius
    const absoluteLateral = Math.abs(projection.lateral)
    if (absoluteLateral <= limit) return null
    const side = Math.sign(projection.lateral) || 1
    return {
      normalX: -projection.normalX * side,
      normalZ: -projection.normalZ * side,
      penetration: absoluteLateral - limit,
      distance: projection.distance,
    }
  }
}

export function createStrip(
  path: TrackPath,
  offset: number,
  width: number,
  y: number,
  material: THREE.Material,
  filter: (index: number) => boolean = () => true
): THREE.Mesh {
  const frames = path.getFrames()
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (let index = 0; index < frames.length; index += 1) {
    if (!filter(index)) continue
    const start = frames[index]
    const end = frames[(index + 1) % frames.length]
    const dx = end.x - start.x
    const dz = end.z - start.z
    const length = Math.hypot(dx, dz) || 1
    const normalX = -dz / length
    const normalZ = dx / length
    const vertex = positions.length / 3
    const points = [
      [start.x + normalX * (offset + width / 2), start.z + normalZ * (offset + width / 2)],
      [start.x + normalX * (offset - width / 2), start.z + normalZ * (offset - width / 2)],
      [end.x + normalX * (offset + width / 2), end.z + normalZ * (offset + width / 2)],
      [end.x + normalX * (offset - width / 2), end.z + normalZ * (offset - width / 2)],
    ]
    for (const [pointIndex, point] of points.entries()) {
      const elevation = pointIndex < 2 ? start.y : end.y
      positions.push(point[0], elevation + y, point[1])
    }
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1)
    indices.push(vertex, vertex + 1, vertex + 2, vertex + 2, vertex + 1, vertex + 3)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

export function createWall(
  path: TrackPath,
  offset: number,
  height: number,
  material: THREE.Material,
  filter: (index: number) => boolean = () => true
): THREE.Mesh {
  const frames = path.getFrames()
  const positions: number[] = []
  const indices: number[] = []
  for (let index = 0; index < frames.length; index += 1) {
    if (!filter(index)) continue
    const start = frames[index]
    const end = frames[(index + 1) % frames.length]
    const dx = end.x - start.x
    const dz = end.z - start.z
    const length = Math.hypot(dx, dz) || 1
    const normalX = -dz / length
    const normalZ = dx / length
    const vertex = positions.length / 3
    const startX = start.x + normalX * offset
    const startZ = start.z + normalZ * offset
    const endX = end.x + normalX * offset
    const endZ = end.z + normalZ * offset
    positions.push(
      startX, start.y + 0.05, startZ,
      startX, start.y + height, startZ,
      endX, end.y + 0.05, endZ,
      endX, end.y + height, endZ
    )
    indices.push(vertex, vertex + 2, vertex + 1, vertex + 1, vertex + 2, vertex + 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function createStartLine(path: TrackPath): THREE.Mesh {
  const frame = path.getFrames()[0]
  const halfWidth = path.data.width / 2
  const halfLength = 0.45
  const positions = [
    frame.x - frame.tangentX * halfLength + frame.normalX * halfWidth,
    frame.y + 0.09,
    frame.z - frame.tangentZ * halfLength + frame.normalZ * halfWidth,
    frame.x - frame.tangentX * halfLength - frame.normalX * halfWidth,
    frame.y + 0.09,
    frame.z - frame.tangentZ * halfLength - frame.normalZ * halfWidth,
    frame.x + frame.tangentX * halfLength + frame.normalX * halfWidth,
    frame.y + 0.09,
    frame.z + frame.tangentZ * halfLength + frame.normalZ * halfWidth,
    frame.x + frame.tangentX * halfLength - frame.normalX * halfWidth,
    frame.y + 0.09,
    frame.z + frame.tangentZ * halfLength - frame.normalZ * halfWidth,
  ]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex([0, 1, 2, 2, 1, 3])
  geometry.computeVertexNormals()
  return new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.8, side: THREE.DoubleSide })
  )
}

export function buildTrack(path: TrackPath): THREE.Group {
  const group = new THREE.Group()
  const width = path.data.width
  const frames = path.getFrames()
  const pitLane = getPitLaneLayout(path)
  const pitOpenings = new Set(pitLane.entrySegments)
  const isCorner = (index: number) => {
    const previous = frames[(index - 1 + frames.length) % frames.length]
    const next = frames[(index + 1) % frames.length]
    return previous.tangentX * next.tangentX + previous.tangentZ * next.tangentZ < 0.985
  }
  const roadMaterial = new THREE.MeshStandardMaterial({
    color: 0x24282e,
    roughness: 0.96,
    side: THREE.DoubleSide,
  })
  const lineMaterial = new THREE.MeshStandardMaterial({
    color: 0xe8edf2,
    roughness: 0.8,
    side: THREE.DoubleSide,
  })
  const redKerbMaterial = new THREE.MeshStandardMaterial({
    color: 0xc93b45,
    roughness: 0.85,
    side: THREE.DoubleSide,
  })
  const whiteKerbMaterial = new THREE.MeshStandardMaterial({
    color: 0xf1f1f1,
    roughness: 0.85,
    side: THREE.DoubleSide,
  })
  const wallMaterial = new THREE.MeshStandardMaterial({
    color: 0xaab5c2,
    roughness: 0.72,
    metalness: 0.15,
    side: THREE.DoubleSide,
  })

  group.add(createStrip(path, 0, width, 0.04, roadMaterial))
  for (const side of [-1, 1]) {
    group.add(createStrip(path, side * (width / 2 - 0.25), 0.18, 0.065, lineMaterial))
    group.add(createStrip(path, side * (width / 2 + 0.3), 0.55, 0.075, redKerbMaterial, (index) => isCorner(index) && index % 2 === 0))
    group.add(createStrip(path, side * (width / 2 + 0.3), 0.55, 0.076, whiteKerbMaterial, (index) => isCorner(index) && index % 2 === 1))
    group.add(
      createWall(
        path,
        side * (width / 2 + TRACK_WALL_OFFSET),
        0.85,
        wallMaterial,
        (index) => side !== PIT_LANE_SIDE || !pitOpenings.has(index)
      )
    )
  }
  group.add(createStartLine(path))
  return group
}
