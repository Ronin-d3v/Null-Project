import './style.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import init, { CarPhysics } from './wasm/f1_physics.js'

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
document.body.appendChild(renderer.domElement)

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

// Load F1 model
const loader = new GLTFLoader()
let carModel: THREE.Group | null = null
let trackModel: THREE.Group | null = null

loader.load(
  '/models/f1.glb',
  (gltf) => {
    carModel = gltf.scene
    carModel.castShadow = true
    carModel.receiveShadow = true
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
    trackModel = gltf.scene
    trackModel.receiveShadow = true
    scene.add(trackModel)
    console.log('Race track loaded!')
  },
  undefined,
  (error) => {
    console.error('Error loading track:', error)
  }
)

// Input handling
const keys: { [key: string]: boolean } = {}

window.addEventListener('keydown', (event) => {
  keys[event.key.toLowerCase()] = true
})

window.addEventListener('keyup', (event) => {
  keys[event.key.toLowerCase()] = false
})

// Game loop
const clock = new THREE.Clock()

async function initWasm() {
  await init()
  carPhysics = new CarPhysics()
  console.log('Rust WASM physics initialized!')
}

function animate() {
  requestAnimationFrame(animate)

  const delta = clock.getDelta()

  // Update car physics using Rust WASM
  if (carPhysics) {
    updateCarPhysicsRust(delta)
    updateCarModel()
  }

  renderer.render(scene, camera)
}

function updateCarPhysicsRust(delta: number) {
  if (!carPhysics) return
  
  // Acceleration (W or ArrowUp)
  if (keys['w'] || keys['arrowup']) {
    carPhysics.accelerate(delta)
  }
  // Braking (S or ArrowDown)
  if (keys['s'] || keys['arrowdown']) {
    carPhysics.brake(delta)
  }
  // Steering left (A or ArrowLeft)
  if (keys['a'] || keys['arrowleft']) {
    carPhysics.steer_left(delta)
  }
  // Steering right (D or ArrowRight)
  if (keys['d'] || keys['arrowright']) {
    carPhysics.steer_right(delta)
  }
  
  // Return steering to center
  if (!keys['a'] && !keys['arrowleft'] && !keys['d'] && !keys['arrowright']) {
    carPhysics.center_steering(delta)
  }
  
  // Update position
  carPhysics.update(delta)
}

function updateCarModel() {
  if (!carPhysics || !carModel) return
  
  const position = carPhysics.get_position()
  const rotation = carPhysics.get_rotation()
  
  carModel.position.set(position[0], position[1], position[2])
  carModel.rotation.y = rotation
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
