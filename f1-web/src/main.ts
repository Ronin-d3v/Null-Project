import './style.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import { getCameraPose } from './camera'
import type { CameraMode, Vec3 } from './camera'
import { combineSteering } from './controlMath'
import { addEnvironment } from './environment'
import type { EnvironmentModels } from './environment'
import { Hud } from './hud'
import { MobileControls } from './mobileControls'
import { RapierVehicle } from './rapierVehicle'
import { TrackPath, buildTrack } from './track'
import type { TrackData } from './track'

const CAR_COLLISION_RADIUS = 1.25
const MODEL_ROTATION_OFFSET = Math.PI
const VISUAL_Y_OFFSET = 0.15

// Scene setup
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x87ceeb)
scene.fog = new THREE.Fog(0x87ceeb, 1400, 4800)

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  5000
)
camera.position.set(0, 5, 10)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.domElement.id = 'game-canvas'
document.body.prepend(renderer.domElement)

const ambientLight = new THREE.AmbientLight(0xffffff, 0.55)
scene.add(ambientLight)

const directionalLight = new THREE.DirectionalLight(0xffffff, 1.1)
directionalLight.position.set(300, 500, 200)
directionalLight.castShadow = true
directionalLight.shadow.mapSize.width = 2048
directionalLight.shadow.mapSize.height = 2048
scene.add(directionalLight)

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(5000, 5000),
  new THREE.MeshStandardMaterial({ color: 0x39733e, roughness: 1 })
)
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
scene.add(ground)

let vehicle: RapierVehicle | null = null
let carModel: THREE.Group | null = null
let trackPath: TrackPath | null = null
let startLights: THREE.Group | null = null
let barrierTemplate: THREE.Group | null = null
let barriersPlaced = false
let cameraMode: CameraMode = 'onboard'
let steeringInput = 0
let raceTime = 0
let lap = 1
let lapStartTime = 0
let bestLap: number | null = null
let previousProgress = 0

const loader = new GLTFLoader()

loader.load(
  '/models/formula-racer.glb',
  (gltf) => {
    carModel = gltf.scene
    carModel.visible = cameraMode === 'chase'
    carModel.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true
        object.receiveShadow = true
      }
    })
    scene.add(carModel)
  },
  undefined,
  (error) => console.error('Error loading Formula Racer:', error)
)

loader.load(
  '/models/start-lights.glb',
  (gltf) => {
    startLights = gltf.scene
    placeStartLights()
  },
  undefined,
  (error) => console.error('Error loading start lights:', error)
)

loader.load(
  '/models/tyre-barrier.glb',
  (gltf) => {
    barrierTemplate = gltf.scene
    placeBarriers()
  },
  undefined,
  (error) => console.error('Error loading tyre barriers:', error)
)

function placeStartLights(): void {
  if (!startLights || !trackPath || startLights.parent) return
  const frame = trackPath.getFrames()[0]
  startLights.position.set(frame.x, 0.05, frame.z)
  startLights.rotation.y = Math.atan2(-frame.normalZ, frame.normalX)
  scene.add(startLights)
}

function placeBarriers(): void {
  if (!barrierTemplate || !trackPath || barriersPlaced) return
  const frames = trackPath.getFrames()
  const offset = trackPath.data.width / 2 + 1.5
  for (let index = 8; index < frames.length; index += 17) {
    const frame = frames[index]
    const side = index % 2 === 0 ? 1 : -1
    const barrier = barrierTemplate.clone(true)
    barrier.position.set(
      frame.x + frame.normalX * side * offset,
      0.05,
      frame.z + frame.normalZ * side * offset
    )
    barrier.rotation.y = Math.atan2(-frame.tangentZ, frame.tangentX)
    scene.add(barrier)
  }
  barriersPlaced = true
}

async function loadEnvironment(): Promise<void> {
  if (!trackPath || !vehicle) return
  const [pitGarages, grandstand, controlTower, gravelCorner, hdr] = await Promise.all([
    loader.loadAsync('/models/pit-garage-block.glb'),
    loader.loadAsync('/models/covered-race-grandstand.glb'),
    loader.loadAsync('/models/race-control-tower.glb'),
    loader.loadAsync('/models/track-corner-with-gravel.glb'),
    new RGBELoader().loadAsync('/models/zwartkops_start_afternoon_1k.hdr'),
  ])
  const models: EnvironmentModels = {
    pitGarages: pitGarages.scene,
    grandstand: grandstand.scene,
    controlTower: controlTower.scene,
    gravelCorner: gravelCorner.scene,
  }
  const placements = addEnvironment(scene, trackPath, models)
  scene.updateMatrixWorld(true)
  for (const placement of placements) {
    vehicle.addObstacle(placement)
  }
  hdr.mapping = THREE.EquirectangularReflectionMapping
  scene.environment = hdr
  scene.background = hdr
}

async function loadTrack(): Promise<void> {
  const response = await fetch('/data/silverstone.json')
  if (!response.ok) throw new Error(`Track request failed: ${response.status}`)
  const data = (await response.json()) as TrackData
  trackPath = new TrackPath(data)
  const track = buildTrack(trackPath)
  scene.add(track)
  const road = track.children[0] as THREE.Mesh
  vehicle = await RapierVehicle.create(trackPath, road)
  try {
    await loadEnvironment()
  } catch (error) {
    console.error('Error loading environment:', error)
  }
  setInitialPose()
  placeStartLights()
  placeBarriers()
}

// Input handling
const keys: { [key: string]: boolean } = {}
const mobileControls = new MobileControls(document)
const hud = new Hud(document)
const cameraToggleElement = document.querySelector<HTMLButtonElement>('#camera-toggle')
if (!cameraToggleElement) throw new Error('Missing element: #camera-toggle')
const cameraToggle: HTMLButtonElement = cameraToggleElement

function isFormField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
}

function setCameraMode(mode: CameraMode): void {
  cameraMode = mode
  cameraToggle.textContent = mode === 'onboard' ? 'Камера: от болида' : 'Камера: снаружи'
  cameraToggle.setAttribute('aria-pressed', String(mode === 'onboard'))
  if (carModel) carModel.visible = mode === 'chase'
  updateCamera()
}

cameraToggle.addEventListener('click', () => {
  setCameraMode(cameraMode === 'onboard' ? 'chase' : 'onboard')
})

window.addEventListener('keydown', (event) => {
  if (isFormField(event.target)) return
  if (event.key.toLowerCase() === 'c' && !event.repeat) {
    setCameraMode(cameraMode === 'onboard' ? 'chase' : 'onboard')
    return
  }
  keys[event.key.toLowerCase()] = true
})

window.addEventListener('keyup', (event) => {
  if (isFormField(event.target)) return
  keys[event.key.toLowerCase()] = false
})

window.addEventListener('blur', () => {
  for (const key of Object.keys(keys)) keys[key] = false
  mobileControls.releaseAll()
})

const clock = new THREE.Clock()

function setInitialPose(): void {
  if (!vehicle || !trackPath) return
  vehicle.reset(trackPath.getStartPose())
  steeringInput = 0
  previousProgress = 0
}

function keyboardSteering(): number {
  const left = keys['a'] || keys['arrowleft']
  const right = keys['d'] || keys['arrowright']
  return (left ? 1 : 0) + (right ? -1 : 0)
}

function getCurrentPose(): { position: Vec3; rotation: number } {
  if (!vehicle) throw new Error('Physics is not initialized')
  const pose = vehicle.getPose()
  return { position: pose.position, rotation: pose.rotation }
}

function updateVehiclePhysics(delta: number): void {
  if (!vehicle) return
  const previousPose = getCurrentPose()
  const touchInput = mobileControls.getInput()
  const targetSteering = combineSteering(keyboardSteering(), touchInput.steering)
  steeringInput += (targetSteering - steeringInput) * Math.min(1, delta * 8)
  const throttle = keys['w'] || keys['arrowup'] || touchInput.accelerate ? 1 : 0
  const brake = keys['s'] || keys['arrowdown'] || touchInput.brake ? 1 : 0
  vehicle.update({ steering: steeringInput, throttle, brake }, delta)

  if (trackPath) {
    const pose = vehicle.getPose()
    const collision = trackPath.getCollision(pose.position, CAR_COLLISION_RADIUS)
    if (collision && collision.distance > trackPath.data.width * 2) {
      vehicle.reset(previousPose)
      steeringInput = 0
    }
  }
}

function updateCarModel(): void {
  if (!vehicle || !carModel) return
  const pose = vehicle.getPose()
  carModel.position.set(
    pose.position[0],
    pose.position[1] + VISUAL_Y_OFFSET,
    pose.position[2]
  )
  carModel.rotation.y = pose.rotation + MODEL_ROTATION_OFFSET
  carModel.visible = cameraMode === 'chase'
}

function updateCamera(): void {
  if (!vehicle) return
  const pose = vehicle.getPose()
  const visualPosition: Vec3 = [
    pose.position[0],
    pose.position[1] + VISUAL_Y_OFFSET,
    pose.position[2],
  ]
  const cameraPose = getCameraPose(visualPosition, pose.rotation, cameraMode)
  camera.position.set(
    cameraPose.position[0],
    cameraPose.position[1],
    cameraPose.position[2]
  )
  camera.lookAt(cameraPose.target[0], cameraPose.target[1], cameraPose.target[2])
}

function updateRace(position: Vec3): number {
  if (trackPath) {
    const projection = trackPath.project(position)
    const totalLength = trackPath.getTotalLength()
    if (previousProgress > totalLength * 0.75 && projection.progress < totalLength * 0.25) {
      const completedLap = raceTime - lapStartTime
      if (completedLap > 10) {
        bestLap = bestLap === null ? completedLap : Math.min(bestLap, completedLap)
        lap += 1
        lapStartTime = raceTime
      }
    }
    previousProgress = projection.progress
  }
  return raceTime - lapStartTime
}

function animate(): void {
  requestAnimationFrame(animate)
  const delta = Math.min(clock.getDelta(), 0.05)
  raceTime += delta
  mobileControls.update(delta)

  if (vehicle) {
    updateVehiclePhysics(delta)
    updateCarModel()
    updateCamera()
    const pose = vehicle.getPose()
    const touchInput = mobileControls.getInput()
    const throttle = keys['w'] || keys['arrowup'] || touchInput.accelerate ? 1 : 0
    const brake = keys['s'] || keys['arrowdown'] || touchInput.brake ? 1 : 0
    const lapTime = updateRace(pose.position)
    hud.update(pose.speed, throttle, brake, pose.lateralSlip, lap, lapTime, bestLap)
  }

  renderer.render(scene, camera)
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

async function start(): Promise<void> {
  await loadTrack()
  setInitialPose()
  updateCamera()
  animate()
}

start().catch((error) => console.error('Failed to start F1 game:', error))
