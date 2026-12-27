import './style.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createCarVisual } from './carVisual'
import type { CarVisual } from './carVisual'
import { getCameraPose, getCockpitCameraPose } from './camera'
import type { CameraMode, Vec3 } from './camera'
import { combineSteering, keyboardInputKey } from './controlMath'
import { RaceTracker } from './raceTracker'
import { Hud } from './hud'
import { MobileControls } from './mobileControls'
import { PitStopSystem } from './pitStop'
import { RapierVehicle } from './rapierVehicle'
import { createRacelineTrack } from './racelineTrack'
import type { RacelineCircuitData } from './racelineTrack'
import { SmokeSystem } from './smoke'
import { TrackPath } from './track'

const VISUAL_Y_OFFSET = 0.02
const FALL_RESET_HEIGHT = -30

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
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1
renderer.domElement.id = 'game-canvas'
document.body.prepend(renderer.domElement)

const ambientLight = new THREE.AmbientLight(0xffffff, 0.45)
scene.add(ambientLight)

const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2)
directionalLight.position.set(300, 500, 200)
directionalLight.castShadow = true
directionalLight.shadow.mapSize.width = 1024
directionalLight.shadow.mapSize.height = 1024
directionalLight.shadow.camera.left = -80
directionalLight.shadow.camera.right = 80
directionalLight.shadow.camera.top = 80
directionalLight.shadow.camera.bottom = -80
directionalLight.shadow.camera.near = 1
directionalLight.shadow.camera.far = 1200
directionalLight.shadow.camera.updateProjectionMatrix()
scene.add(directionalLight)
scene.add(directionalLight.target)

const smoke = new SmokeSystem(96)
scene.add(smoke.points)

let vehicle: RapierVehicle | null = null
let carVisual: CarVisual | null = null
let pitStop: PitStopSystem | null = null
let trackPath: TrackPath | null = null
let startLights: THREE.Group | null = null
let cameraMode: CameraMode = 'onboard'
let steeringInput = 0
let raceTime = 0
let lap = 1
let lapStartTime = 0
let bestLap: number | null = null
let raceTracker: RaceTracker | null = null
let smokeAccumulator = 0

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

async function loadCar(): Promise<void> {
  try {
    let gltf
    try {
      gltf = await loader.loadAsync('/models/f1-sf25.glb')
    } catch (error) {
      console.error('Error loading SF-25, trying Formula Racer:', error)
      gltf = await loader.loadAsync('/models/formula-racer.glb')
    }
    const visual = createCarVisual(gltf.scene)
    visual.root.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true
        object.receiveShadow = true
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        for (const material of materials) {
          if ('envMapIntensity' in material) material.envMapIntensity = 0.85
        }
      }
    })
    carVisual = visual
    scene.add(visual.root)
    updateCarModel(0)
  } catch (error) {
    console.error('Error loading Formula Racer:', error)
    throw error
  }
}

loader.load(
  '/models/start-lights.glb',
  (gltf) => {
    startLights = gltf.scene
    placeStartLights()
  },
  undefined,
  (error) => console.error('Error loading start lights:', error)
)

function placeStartLights(): void {
  if (!startLights || !trackPath || startLights.parent) return
  const frame = trackPath.getFrames()[0]
  startLights.position.set(frame.x, frame.y + 0.05, frame.z)
  startLights.rotation.y = Math.atan2(-frame.normalZ, frame.normalX)
  scene.add(startLights)
}

async function loadHdr(): Promise<void> {
  try {
    const hdr = await new HDRLoader().loadAsync('/models/zwartkops_start_afternoon_1k.hdr')
    hdr.mapping = THREE.EquirectangularReflectionMapping
    scene.environment = hdr
    scene.background = hdr
  } catch (error) {
    console.warn('Error loading HDR, using fallback lighting:', error)
  }
}

async function loadTrack(): Promise<void> {
  const [response, gltf] = await Promise.all([
    fetch('/data/raceline-silverstone.json'),
    loader.loadAsync('/models/silverstone-raceline.glb'),
  ])
  if (!response.ok) throw new Error(`Track request failed: ${response.status}`)
  const data = (await response.json()) as RacelineCircuitData
  trackPath = createRacelineTrack(data)

  const trackScene = gltf.scene
  trackScene.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = false
      object.receiveShadow = true
    }
  })
  scene.add(trackScene)

  vehicle = await RapierVehicle.createFromScene(trackPath, trackScene)
  setInitialPose()
  pitStop = new PitStopSystem(scene, trackPath)
  placeStartLights()
}

const keys: { [key: string]: boolean } = {}
const mobileControls = new MobileControls(document)
const hud = new Hud(document)
const cameraToggleElement = document.querySelector<HTMLButtonElement>('#camera-toggle')
if (!cameraToggleElement) throw new Error('Missing element: #camera-toggle')
const cameraToggle: HTMLButtonElement = cameraToggleElement
const loadingStatusElement = document.querySelector<HTMLDivElement>('#loading-status')
const loadingMessageElement = document.querySelector<HTMLSpanElement>('#loading-message')
const loadingRetryElement = document.querySelector<HTMLButtonElement>('#loading-retry')
if (!loadingStatusElement || !loadingMessageElement || !loadingRetryElement) {
  throw new Error('Missing loading status elements')
}
const loadingStatus: HTMLDivElement = loadingStatusElement
const loadingMessage: HTMLSpanElement = loadingMessageElement
const loadingRetry: HTMLButtonElement = loadingRetryElement
loadingRetry.addEventListener('click', () => window.location.reload())

function setLoading(message: string | null, canRetry = false): void {
  loadingStatus.hidden = message === null
  if (message !== null) loadingMessage.textContent = message
  loadingRetry.hidden = !canRetry
}

function isFormField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
}

function configureCamera(): void {
  camera.near = cameraMode === 'onboard' ? 0.02 : 0.1
  camera.fov = cameraMode === 'onboard' ? 68 : 75
  camera.updateProjectionMatrix()
}

function setCameraMode(mode: CameraMode): void {
  cameraMode = mode
  cameraToggle.textContent = mode === 'onboard' ? 'Камера: от болида' : 'Камера: снаружи'
  cameraToggle.setAttribute('aria-pressed', String(mode === 'onboard'))
  configureCamera()
  updateCamera()
}

cameraToggle.addEventListener('click', () => {
  setCameraMode(cameraMode === 'onboard' ? 'chase' : 'onboard')
})

document.querySelector<HTMLButtonElement>('#reset-vehicle')?.addEventListener('click', resetDrive)

window.addEventListener('keydown', (event) => {
  if (isFormField(event.target)) return
  const key = keyboardInputKey(event)
  if (key === 'c' && !event.repeat) {
    setCameraMode(cameraMode === 'onboard' ? 'chase' : 'onboard')
    return
  }
  if (key === 'r' && !event.repeat) {
    resetDrive()
    return
  }
  keys[key] = true
})

window.addEventListener('keyup', (event) => {
  keys[keyboardInputKey(event)] = false
})

window.addEventListener('blur', () => {
  for (const key of Object.keys(keys)) keys[key] = false
  mobileControls.releaseAll()
})

const timer = new THREE.Timer()
timer.connect(document)

function setInitialPose(): void {
  if (!vehicle || !trackPath) return
  pitStop?.cancel()
  vehicle.reset(trackPath.getStartPose())
  raceTracker = new RaceTracker(trackPath.getTotalLength())
  raceTracker.reset(trackPath.project(vehicle.getPose().position).progress)
  steeringInput = 0
  smokeAccumulator = 0
}

function resetDrive(): void {
  setInitialPose()
  lapStartTime = raceTime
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

  const pose = vehicle.getPose()
  if (pose.position[1] < FALL_RESET_HEIGHT) {
    vehicle.reset(previousPose)
    steeringInput = 0
    if (trackPath && raceTracker) {
      raceTracker.reset(trackPath.project(previousPose.position).progress)
      lapStartTime = raceTime
    }
  }
}

function updateCarModel(delta: number): void {
  if (!vehicle || !carVisual) return
  const pose = vehicle.getPose()
  carVisual.root.position.set(
    pose.position[0],
    pose.position[1] + VISUAL_Y_OFFSET,
    pose.position[2]
  )
  carVisual.root.quaternion.set(
    pose.quaternion.x,
    pose.quaternion.y,
    pose.quaternion.z,
    pose.quaternion.w
  )
  carVisual.root.visible = true
  carVisual.update(steeringInput, pose.speed, delta, vehicle.getWheelStates())
  directionalLight.position.set(
    pose.position[0] + 300,
    pose.position[1] + 500,
    pose.position[2] + 200
  )
  directionalLight.target.position.set(pose.position[0], pose.position[1], pose.position[2])
  directionalLight.target.updateMatrixWorld()
}

function updateCamera(): void {
  if (!vehicle) return
  carVisual?.setDriverVisible(cameraMode !== 'onboard')
  const pose = vehicle.getPose()
  let cameraPose
  if (cameraMode === 'onboard' && carVisual) {
    cameraPose = getCockpitCameraPose(
      carVisual.getCockpitPosition(),
      pose.rotation,
      pose.quaternion
    )
  } else {
    const visualPosition: Vec3 = [
      pose.position[0],
      pose.position[1] + VISUAL_Y_OFFSET,
      pose.position[2],
    ]
    cameraPose = getCameraPose(visualPosition, pose.rotation, cameraMode)
  }
  camera.position.set(
    cameraPose.position[0],
    cameraPose.position[1],
    cameraPose.position[2]
  )
  camera.lookAt(cameraPose.target[0], cameraPose.target[1], cameraPose.target[2])
}

function updateSmoke(delta: number): void {
  if (!vehicle || !carVisual) {
    smoke.update(delta)
    return
  }
  const pose = vehicle.getPose()
  const touchInput = mobileControls.getInput()
  const braking = keys['s'] || keys['arrowdown'] || touchInput.brake
  const speed = Math.abs(pose.speed)
  const brakeIntensity = braking && speed > 4 ? Math.min(1, speed / 35) : 0
  const slideIntensity = pose.lateralSlip > 0.25 && speed > 8 ? pose.lateralSlip : 0
  const intensity = Math.max(brakeIntensity, slideIntensity)
  const rearPositions = carVisual.getRearWheelPositions()
  smokeAccumulator = Math.min(smokeAccumulator + delta * intensity * 36, 4)
  while (smokeAccumulator >= 1 && rearPositions.length > 0) {
    smokeAccumulator -= 1
    const position = rearPositions[Math.floor(Math.random() * rearPositions.length)]
    smoke.emit(
      [position[0], position[1] - 0.2, position[2]],
      [(Math.random() - 0.5) * 1.5, 0.4 + Math.random() * 0.5, (Math.random() - 0.5) * 1.5],
      0.8 + Math.random() * 0.7,
      0.25 + Math.random() * 0.25
    )
  }
  smoke.update(delta)
}

function updateRace(position: Vec3): number {
  if (trackPath && raceTracker) {
    const projection = trackPath.project(position)
    if (raceTracker.update(projection.progress)) {
      const completedLap = raceTime - lapStartTime
      if (completedLap > 10) {
        bestLap = bestLap === null ? completedLap : Math.min(bestLap, completedLap)
        lap += 1
      }
      lapStartTime = raceTime
    }
  }
  return raceTime - lapStartTime
}

function animate(timestamp: number): void {
  requestAnimationFrame(animate)
  timer.update(timestamp)
  const frameDelta = Math.max(0, timer.getDelta())
  const delta = Math.min(frameDelta, 0.05)
  raceTime += frameDelta
  mobileControls.update(delta)

  if (vehicle && trackPath && pitStop) {
    pitStop.update(delta, vehicle.getPose())
    vehicle.setExternalHold(pitStop.active)
    updateVehiclePhysics(delta)
    updateCarModel(delta)
    if (carVisual) {
      carVisual.root.position.y += pitStop.carLift
      carVisual.setWheelsVisible(!pitStop.wheelsHidden)
    }
    updateCamera()
    if (pitStop.active) smoke.update(delta)
    else updateSmoke(delta)
    const pose = vehicle.getPose()
    const touchInput = mobileControls.getInput()
    const throttle = keys['w'] || keys['arrowup'] || touchInput.accelerate ? 1 : 0
    const brake = keys['s'] || keys['arrowdown'] || touchInput.brake ? 1 : 0
    const lapTime = updateRace(pose.position)
    hud.update(pose.speed, throttle, brake, pose.lateralSlip, lap, lapTime, bestLap)
  } else {
    vehicle?.setExternalHold(false)
    carVisual?.setWheelsVisible(true)
    smoke.update(delta)
  }

  renderer.render(scene, camera)
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
  renderer.setSize(window.innerWidth, window.innerHeight)
})

async function start(): Promise<void> {
  setLoading('Загрузка трассы и болида…')
  configureCamera()
  void loadHdr()
  await Promise.all([loadTrack(), loadCar()])
  setInitialPose()
  updateCarModel(0)
  updateCamera()
  await renderer.compileAsync(scene, camera)
  timer.reset()
  setLoading(null)
  requestAnimationFrame(animate)
}

start().catch((error) => {
  console.error('Failed to start F1 game:', error)
  setLoading('Не удалось загрузить игру. Проверьте соединение и обновите страницу.', true)
})
