import './style.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import init, { CarPhysics } from './wasm/f1_physics.js'
import { getCameraPose } from './camera'
import type { CameraMode, Vec3 } from './camera'
import { CollisionWorld } from './collision'
import { combineSteering } from './controlMath'
import { MobileControls } from './mobileControls'

const INITIAL_POSITION: Vec3 = [-16, 0.2, 12]
const INITIAL_ROTATION = -Math.PI / 2
const MODEL_ROTATION_OFFSET = Math.PI / 2

// Scene setup
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x87ceeb) // Sky blue

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
)
camera.position.set(0, 5, 10)
camera.lookAt(0, 0, 0)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.domElement.id = 'game-canvas'
document.body.prepend(renderer.domElement)

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
scene.add(ambientLight)

const directionalLight = new THREE.DirectionalLight(0xffffff, 1)
directionalLight.position.set(10, 20, 10)
directionalLight.castShadow = true
directionalLight.shadow.mapSize.width = 2048
directionalLight.shadow.mapSize.height = 2048
scene.add(directionalLight)

// Ground plane
const groundGeometry = new THREE.PlaneGeometry(200, 200)
const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x228b22 })
const ground = new THREE.Mesh(groundGeometry, groundMaterial)
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
scene.add(ground)

// Rust WASM Physics
let carPhysics: CarPhysics | null = null
let collisionWorld: CollisionWorld | null = null
let cameraMode: CameraMode = 'onboard'

// Load F1 model
const loader = new GLTFLoader()
let carModel: THREE.Group | null = null

loader.load(
  '/models/f1.glb',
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
    console.log('F1 model loaded!')
  },
  undefined,
  (error) => {
    console.error('Error loading F1 model:', error)
  }
)

// Load race track
loader.load(
  '/models/club-circuit.glb',
  (gltf) => {
    const track = gltf.scene
    track.traverse((object) => {
      if (object instanceof THREE.Mesh) object.receiveShadow = true
    })
    track.updateMatrixWorld(true)
    scene.add(track)
    collisionWorld = new CollisionWorld(track)
    setInitialPose()
    console.log('Race track loaded!')
  },
  undefined,
  (error) => {
    console.error('Error loading track:', error)
  }
)

// Input handling
const keys: { [key: string]: boolean } = {}
const mobileControls = new MobileControls(document)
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

// Game loop
const clock = new THREE.Clock()

function setInitialPose(): void {
  if (!carPhysics) return
  carPhysics.set_pose(
    INITIAL_POSITION[0],
    INITIAL_POSITION[1],
    INITIAL_POSITION[2],
    INITIAL_ROTATION
  )
}

async function initWasm() {
  await init()
  carPhysics = new CarPhysics()
  setInitialPose()
  updateCamera()
  console.log('Rust WASM physics initialized!')
}

function animate() {
  requestAnimationFrame(animate)

  const delta = Math.min(clock.getDelta(), 0.05)
  mobileControls.update(delta)

  // Update car physics using Rust WASM
  if (carPhysics) {
    updateCarPhysicsRust(delta)
    updateCarModel()
    updateCamera()
    mobileControls.updateTelemetry(carPhysics.get_speed())
  }

  renderer.render(scene, camera)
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

function updateCarPhysicsRust(delta: number) {
  if (!carPhysics) return

  const previousPose = getCurrentPose()
  const touchInput = mobileControls.getInput()
  const targetSteering = combineSteering(keyboardSteering(), touchInput.steering)
  const steeringError = targetSteering - carPhysics.get_steering()

  if (Math.abs(steeringError) > 0.001) {
    const steeringDelta = delta * Math.min(1, Math.abs(steeringError))
    if (steeringError > 0) {
      carPhysics.steer_left(steeringDelta)
    } else {
      carPhysics.steer_right(steeringDelta)
    }
  }

  // Acceleration (W or ArrowUp)
  if (keys['w'] || keys['arrowup'] || touchInput.accelerate) {
    carPhysics.accelerate(delta)
  }
  // Braking (S or ArrowDown)
  if (keys['s'] || keys['arrowdown'] || touchInput.brake) {
    carPhysics.brake(delta)
  }

  carPhysics.update(delta)
  const proposedPose = getCurrentPose()
  if (collisionWorld && !collisionWorld.isPositionValid(proposedPose.position)) {
    carPhysics.collide(
      previousPose.position[0],
      previousPose.position[1],
      previousPose.position[2],
      previousPose.rotation
    )
  }
}

function updateCarModel() {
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

// Handle window resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

// Initialize WASM and start animation
initWasm().then(() => {
  animate()
  console.log('F1 Game initialized with Rust WASM physics!')
})
