import * as THREE from 'three'

const SURFACE_MESHES = new Set(
  [
    'road/asphalt',
    'edge-lines/edge',
    'kerbs/edge',
    'kerbs/red',
    'runoff/gravel',
    'shoulder/runoff',
    'terrain/ground',
    'terrain-extension/land',
    'pitlane/asphalt',
    'pitlane/working-apron',
    'pitlane/edge-fill',
    'pitlane/excavated-runoff/gravel',
    'pitlane/excavated-shoulder/runoff',
  ].map(normalizeRacelineMeshName)
)

const BARRIER_PREFIXES = [
  'barrierposts',
  'barrierterminals',
  'barrierssteel',
  'tyrebarriers',
]

const SOLID_PREFIXES = [
  'pitlaneseparator',
  'standmap',
  'hero01',
  'urbanmaptile',
  'scenerydetailequipment',
  'scenerydetailfence',
  'scenerydetailfoundations',
  'scenerydetailtires',
  'brakeboards',
  'scenerywood',
].map(normalizeRacelineMeshName)

export function normalizeRacelineMeshName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '')
}

export function isRacelineCollisionMesh(name: string): boolean {
  const normalized = normalizeRacelineMeshName(name)
  if (SURFACE_MESHES.has(normalized)) return true
  if (/^terraingroundfinish\d+$/.test(normalized)) return true
  if (/^pitlaneexcavatedterrain/.test(normalized)) return true
  if (/^pitlanejunction(?:edge|kerbs|track)/.test(normalized)) return true
  return BARRIER_PREFIXES.some((prefix) => normalized.startsWith(prefix))
}

export function isRacelineSolidMesh(name: string): boolean {
  const normalized = normalizeRacelineMeshName(name)
  return SOLID_PREFIXES.some((prefix) => normalized.startsWith(prefix))
}

export function getRacelineCollisionMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = []
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    if (
      isRacelineCollisionMesh(object.name) ||
      isRacelineCollisionMesh(object.geometry.name)
    ) {
      meshes.push(object)
    }
  })
  return meshes
}

export function getRacelineSolidCollisionMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = []
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    if (
      isRacelineSolidMesh(object.name) ||
      isRacelineSolidMesh(object.geometry.name)
    ) {
      meshes.push(object)
    }
  })
  return meshes
}
