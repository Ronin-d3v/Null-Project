import './style.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import init, { CarPhysics } from './wasm/f1_physics.js'
import { getCameraPose } from './camera'
import type { CameraMode, Vec3 } from './camera'
import { combineSteering } from './controlMath'
import { Hud } from './hud'
import { MobileControls } from './mobileControls'
import { TrackPath, buildTrack } from './track'
import type { TrackData } from './track'

const CAR_COLLISION_RADIUS = 1.25
const MODEL_ROTATION_OFFSET = Math.PI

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

let carPhysics: CarPhysics | null = null
let carModel: THREE.Group | null = null
let trackPath: TrackPath | null = null
let startLights: THREE.Group | null = null
let barrierTemplate: THREE.Group | null = null
let barriersPlaced = false
let cameraMode: CameraMode = 'onboard'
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

async function loadTrack(): Promise<void> {
  const response = await fetch('/data/silverstone.json')
  if (!response.ok) throw new Error(`Track request failed: ${response.status}`)
  const data = (await response.json()) as TrackData
  trackPath = new TrackPath(data)
  scene.add(buildTrack(trackPath))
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
  if (!carPhysics || !trackPath) return
  const pose = trackPath.getStartPose()
  carPhysics.set_pose(
    pose.position[0],
    pose.position[1],
    pose.position[2],
    pose.rotation
  )
  previousProgress = 0
}

async function initWasm(): Promise<void> {
  await init()
  carPhysics = new CarPhysics()
}

function keyboardSteering(): number {
  const left = keys['a'] || keys['arrowleft']
  const right = keys['d'] || keys['arrowright']
  return (left ? 1 : 0) + (right ? -1 : 0)
}

function getCurrentPose(): { position: Vec3; rotation: number } {
  if (!carPhysics) throw new Error('Physics is not initialized')
  const position = carPhysics.get_position()
  return {
    position: [position[0], position[1], position[2]],
    rotation: carPhysics.get_rotation(),
  }
}

function updateCarPhysicsRust(delta: number): void {
  if (!carPhysics) return
  const previousPose = getCurrentPose()
  const touchInput = mobileControls.getInput()
  const targetSteering = combineSteering(keyboardSteering(), touchInput.steering)
  const steeringError = targetSteering - carPhysics.get_steering()

  if (Math.abs(steeringError) > 0.001) {
    const steeringDelta = delta * Math.min(1, Math.abs(steeringError))
    if (steeringError > 0) carPhysics.steer_left(steeringDelta)
    else carPhysics.steer_right(steeringDelta)
  }

  if (keys['w'] || keys['arrowup'] || touchInput.accelerate) carPhysics.accelerate(delta)
  if (keys['s'] || keys['arrowdown'] || touchInput.brake) carPhysics.brake(delta)

  carPhysics.update(delta)
  const proposedPose = getCurrentPose()
  if (trackPath) {
    const collision = trackPath.getCollision(proposedPose.position, CAR_COLLISION_RADIUS)
    if (collision) {
      if (collision.distance > trackPath.data.width * 2) {
        carPhysics.collide(
          previousPose.position[0],
          previousPose.position[1],
          previousPose.position[2],
          previousPose.rotation
        )
      } else {
        carPhysics.collide_with_normal(
          collision.normalX,
          collision.normalZ,
          collision.penetration
        )
      }
    }
  }
}

function updateCarModel(): void {
  if (!carPhysics || !carModel) return
  const position = carPhysics.get_position()
  const rotation = carPhysics.get_rotation()
  carModel.position.set(position[0], position[1], position[2])
  carModel.rotation.y = rotation + MODEL_ROTATION_OFFSET
  carModel.visible = cameraMode === 'chase'
}

function updateCamera(): void {
  if (!carPhysics) return
  const position = carPhysics.get_position()
  const pose = getCameraPose(
    [position[0], position[1], position[2]],
    carPhysics.get_rotation(),
    cameraMode
  )
  camera.position.set(pose.position[0], pose.position[1], pose.position[2])
  camera.lookAt(pose.target[0], pose.target[1], pose.target[2])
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

function getSlip(velocity: Float32Array, rotation: number): number {
  const rightX = Math.cos(rotation)
  const rightZ = -Math.sin(rotation)
  const lateral = velocity[0] * rightX + velocity[1] * rightZ
  return Math.min(Math.abs(lateral) / 18, 1)
}

function animate(): void {
  requestAnimationFrame(animate)
  const delta = Math.min(clock.getDelta(), 0.05)
  raceTime += delta
  mobileControls.update(delta)

  if (carPhysics) {
    updateCarPhysicsRust(delta)
    updateCarModel()
    updateCamera()
    const position = carPhysics.get_position()
    const touchInput = mobileControls.getInput()
    const throttle = keys['w'] || keys['arrowup'] || touchInput.accelerate ? 1 : 0
    const brake = keys['s'] || keys['arrowdown'] || touchInput.brake ? 1 : 0
    const lapTime = updateRace([position[0], position[1], position[2]])
    hud.update(
      carPhysics.get_speed(),
      throttle,
      brake,
      getSlip(carPhysics.get_velocity(), carPhysics.get_rotation()),
      lap,
      lapTime,
      bestLap
    )
  }

  renderer.render(scene, camera)
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

async function start(): Promise<void> {
  await Promise.all([initWasm(), loadTrack()])
  setInitialPose()
  updateCamera()
  animate()
}

start().catch((error) => console.error('Failed to start F1 game:', error))
