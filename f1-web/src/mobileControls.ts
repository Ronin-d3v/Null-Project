import {
  DEFAULT_SENSITIVITY,
  clamp,
  normalizeAngle,
  normalizeSensitivity,
  pointerAngle,
  steeringFromDrag,
} from './controlMath'
import { getTelemetry } from './telemetry'
import { isPedalPressed } from './pedalState'
import type { Pedal } from './pedalState'

const SENSITIVITY_STORAGE_KEY = 'f1-steering-sensitivity'

export interface DriveInput {
  steering: number
  accelerate: boolean
  brake: boolean
}

function requiredElement<T extends HTMLElement>(
  root: ParentNode,
  selector: string
): T {
  const element = root.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}

function readSensitivity(): number {
  try {
    const stored = localStorage.getItem(SENSITIVITY_STORAGE_KEY)
    if (stored === null || stored.trim() === '') return DEFAULT_SENSITIVITY
    return normalizeSensitivity(Number(stored))
  } catch {
    return DEFAULT_SENSITIVITY
  }
}

function writeSensitivity(value: number): void {
  try {
    localStorage.setItem(SENSITIVITY_STORAGE_KEY, String(value))
  } catch {
    return
  }
}

async function requestLandscape(): Promise<void> {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen()
    }
    if (screen.orientation?.lock) {
      await screen.orientation.lock('landscape')
    }
  } catch {
    return
  }
}

export class MobileControls {
  private readonly wheel: HTMLElement
  private readonly rotor: HTMLElement
  private readonly gasPedal: HTMLButtonElement
  private readonly brakePedal: HTMLButtonElement
  private readonly sensitivityInput: HTMLInputElement
  private readonly sensitivityValue: HTMLElement
  private readonly speedValue: HTMLElement
  private readonly rpmValue: HTMLElement
  private readonly tachFill: HTMLElement
  private sensitivity = DEFAULT_SENSITIVITY
  private targetSteering = 0
  private visualSteering = 0
  private wheelPointer: number | null = null
  private dragStartAngle = 0
  private dragStartSteering = 0
  private readonly pedalPointers = new Map<number, Pedal>()
  private readonly keyboardPedals = new Set<Pedal>()
  private lastSpeed = -1
  private lastRpm = -1
  private lastRpmRatio = -1

  constructor(root: ParentNode) {
    this.wheel = requiredElement<HTMLElement>(root, '#steering-wheel')
    this.rotor = requiredElement<HTMLElement>(root, '#steering-rotor')
    this.gasPedal = requiredElement<HTMLButtonElement>(root, '#gas-pedal')
    this.brakePedal = requiredElement<HTMLButtonElement>(root, '#brake-pedal')
    this.sensitivityInput = requiredElement<HTMLInputElement>(
      root,
      '#steering-sensitivity'
    )
    this.sensitivityValue = requiredElement<HTMLElement>(root, '#sensitivity-value')
    this.speedValue = requiredElement<HTMLElement>(root, '#speed-value')
    this.rpmValue = requiredElement<HTMLElement>(root, '#rpm-value')
    this.tachFill = requiredElement<HTMLElement>(root, '#tach-fill')

    this.sensitivity = readSensitivity()
    this.sensitivityInput.value = String(this.sensitivity)
    this.updateSensitivityLabel()
    this.bindWheel()
    this.bindPedal(this.gasPedal, 'gas')
    this.bindPedal(this.brakePedal, 'brake')
    this.bindSettings(root)
    this.bindLandscapeButtons(root)
    this.sensitivityInput.addEventListener('input', () => {
      this.sensitivity = normalizeSensitivity(this.sensitivityInput.valueAsNumber)
      this.updateSensitivityLabel()
      writeSensitivity(this.sensitivity)
    })
    this.updateWheel()
    this.updatePedals()
    this.updateTelemetry(0)
  }

  getInput(): DriveInput {
    return {
      steering: this.targetSteering,
      accelerate: isPedalPressed(this.pedalPointers, this.keyboardPedals, 'gas'),
      brake: isPedalPressed(this.pedalPointers, this.keyboardPedals, 'brake'),
    }
  }

  update(delta: number): void {
    const factor = 1 - Math.exp(-Math.max(0, delta) * 14)
    this.visualSteering += (this.targetSteering - this.visualSteering) * factor
    this.updateWheel()
  }

  updateTelemetry(speed: number): void {
    const telemetry = getTelemetry(speed)
    if (telemetry.speedKmh !== this.lastSpeed) {
      this.speedValue.textContent = String(telemetry.speedKmh)
      this.lastSpeed = telemetry.speedKmh
    }
    if (telemetry.rpm !== this.lastRpm) {
      this.rpmValue.textContent = String(telemetry.rpm)
      this.lastRpm = telemetry.rpm
    }
    if (telemetry.rpmRatio !== this.lastRpmRatio) {
      this.tachFill.style.transform = `scaleX(${telemetry.rpmRatio})`
      this.lastRpmRatio = telemetry.rpmRatio
    }
  }

  releaseAll(): void {
    this.wheelPointer = null
    this.targetSteering = 0
    this.visualSteering = 0
    this.pedalPointers.clear()
    this.keyboardPedals.clear()
    this.updateWheel()
    this.updatePedals()
  }

  private updateSensitivityLabel(): void {
    this.sensitivityValue.textContent = `${Math.round(this.sensitivity * 100)}%`
  }

  private updateWheel(): void {
    const angle = -this.visualSteering * 135
    this.rotor.style.transform = `rotate(${angle}deg)`
    this.wheel.setAttribute('aria-valuenow', String(Math.round(this.targetSteering * 100)))
  }

  private updatePedals(): void {
    const gasPressed = isPedalPressed(this.pedalPointers, this.keyboardPedals, 'gas')
    const brakePressed = isPedalPressed(this.pedalPointers, this.keyboardPedals, 'brake')
    this.gasPedal.classList.toggle('is-active', gasPressed)
    this.brakePedal.classList.toggle('is-active', brakePressed)
    this.gasPedal.setAttribute('aria-pressed', String(gasPressed))
    this.brakePedal.setAttribute('aria-pressed', String(brakePressed))
  }

  private bindWheel(): void {
    this.wheel.addEventListener('pointerdown', (event) => {
      if (this.wheelPointer !== null) return
      if (event.pointerType === 'mouse' && event.button !== 0) return
      event.preventDefault()
      this.wheelPointer = event.pointerId
      this.wheel.setPointerCapture(event.pointerId)
      const rect = this.wheel.getBoundingClientRect()
      this.dragStartAngle = pointerAngle(
        event.clientX,
        event.clientY,
        rect.left + rect.width / 2,
        rect.top + rect.height / 2
      )
      this.dragStartSteering = this.targetSteering
    })

    this.wheel.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.wheelPointer) return
      event.preventDefault()
      const rect = this.wheel.getBoundingClientRect()
      const angle = pointerAngle(
        event.clientX,
        event.clientY,
        rect.left + rect.width / 2,
        rect.top + rect.height / 2
      )
      this.targetSteering = steeringFromDrag(
        this.dragStartSteering,
        normalizeAngle(angle - this.dragStartAngle),
        this.sensitivity
      )
      this.visualSteering = this.targetSteering
      this.updateWheel()
    })

    const releaseWheel = (event: PointerEvent) => {
      if (event.pointerId !== this.wheelPointer) return
      this.wheelPointer = null
      this.targetSteering = 0
      if (this.wheel.hasPointerCapture(event.pointerId)) {
        this.wheel.releasePointerCapture(event.pointerId)
      }
      this.updateWheel()
    }

    this.wheel.addEventListener('pointerup', releaseWheel)
    this.wheel.addEventListener('pointercancel', releaseWheel)
    this.wheel.addEventListener('lostpointercapture', (event) => {
      if (event.pointerId !== this.wheelPointer) return
      this.wheelPointer = null
      this.targetSteering = 0
      this.updateWheel()
    })

    this.wheel.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Home') {
        this.targetSteering = 0
      } else {
        const direction = event.key === 'ArrowLeft' ? 1 : -1
        this.targetSteering = clamp(
          this.targetSteering + direction * 0.1 * this.sensitivity,
          -1,
          1
        )
      }
      this.visualSteering = this.targetSteering
      this.updateWheel()
    })

    this.wheel.addEventListener('keyup', (event) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      this.targetSteering = 0
      this.updateWheel()
    })
  }

  private bindPedal(element: HTMLButtonElement, pedal: Pedal): void {
    element.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      event.preventDefault()
      this.pedalPointers.set(event.pointerId, pedal)
      element.setPointerCapture(event.pointerId)
      this.updatePedals()
    })

    const releasePedal = (event: PointerEvent) => {
      if (this.pedalPointers.get(event.pointerId) !== pedal) return
      this.pedalPointers.delete(event.pointerId)
      this.updatePedals()
    }

    element.addEventListener('pointerup', releasePedal)
    element.addEventListener('pointercancel', releasePedal)
    element.addEventListener('lostpointercapture', releasePedal)
    element.addEventListener('keydown', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      event.stopPropagation()
      this.keyboardPedals.add(pedal)
      this.updatePedals()
    })
    element.addEventListener('keyup', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      event.stopPropagation()
      this.keyboardPedals.delete(pedal)
      this.updatePedals()
    })
    element.addEventListener('blur', () => {
      this.keyboardPedals.delete(pedal)
      this.updatePedals()
    })
  }

  private bindSettings(root: ParentNode): void {
    const toggle = requiredElement<HTMLButtonElement>(root, '#settings-toggle')
    const panel = requiredElement<HTMLElement>(root, '#settings-panel')
    const close = requiredElement<HTMLButtonElement>(root, '#settings-close')
    const setOpen = (open: boolean) => {
      panel.hidden = !open
      toggle.setAttribute('aria-expanded', String(open))
    }

    toggle.addEventListener('click', () => setOpen(Boolean(panel.hidden)))
    close.addEventListener('click', () => setOpen(false))
    panel.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') setOpen(false)
    })
  }

  private bindLandscapeButtons(root: ParentNode): void {
    root.querySelectorAll<HTMLButtonElement>('[data-landscape]').forEach((button) => {
      button.addEventListener('click', () => void requestLandscape())
    })
  }
}
