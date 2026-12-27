import { clamp } from './controlMath'
import { getGear, getTelemetry } from './telemetry'

function requiredElement<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}

export function formatLapTime(seconds: number): string {
  const totalMilliseconds = Number.isFinite(seconds)
    ? Math.max(0, Math.round(seconds * 1000))
    : 0
  const minutes = Math.floor(totalMilliseconds / 60000)
  const remaining = totalMilliseconds - minutes * 60000
  const wholeSeconds = Math.floor(remaining / 1000)
  const milliseconds = remaining % 1000
  return `${String(minutes).padStart(2, '0')}:${String(wholeSeconds).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`
}

export class Hud {
  private readonly speedValue: HTMLElement
  private readonly rpmValue: HTMLElement
  private readonly gearValue: HTMLElement
  private readonly tachFill: HTMLElement
  private readonly throttleFill: HTMLElement
  private readonly brakeFill: HTMLElement
  private readonly gripValue: HTMLElement
  private readonly gripFill: HTMLElement
  private readonly lapValue: HTMLElement
  private readonly lapTimeValue: HTMLElement
  private readonly bestLapValue: HTMLElement
  private readonly shiftLights: HTMLElement[]
  private readonly wheelShiftLights: HTMLElement[]
  private lastSpeed = -1
  private lastRpm = -1
  private lastGear = ''
  private lastLapTime = ''
  private lastBestLap = ''

  constructor(root: ParentNode) {
    this.speedValue = requiredElement(root, '#speed-value')
    this.rpmValue = requiredElement(root, '#rpm-value')
    this.gearValue = requiredElement(root, '#gear-value')
    this.tachFill = requiredElement(root, '#tach-fill')
    this.throttleFill = requiredElement(root, '#throttle-fill')
    this.brakeFill = requiredElement(root, '#brake-fill')
    this.gripValue = requiredElement(root, '#grip-value')
    this.gripFill = requiredElement(root, '#grip-fill')
    this.lapValue = requiredElement(root, '#lap-value')
    this.lapTimeValue = requiredElement(root, '#lap-time-value')
    this.bestLapValue = requiredElement(root, '#best-lap-value')
    this.shiftLights = Array.from(root.querySelectorAll<HTMLElement>('.shift-light'))
    this.wheelShiftLights = Array.from(
      root.querySelectorAll<HTMLElement>('.steering-wheel__shift-lights span')
    )
  }

  private updateShiftLights(lights: readonly HTMLElement[], ratio: number): void {
    lights.forEach((light, index) => {
      light.classList.toggle('is-on', ratio >= (index + 1) / lights.length)
    })
  }

  update(
    speed: number,
    throttle: number,
    brake: number,
    slip: number,
    lap: number,
    lapTime: number,
    bestLap: number | null
  ): void {
    const telemetry = getTelemetry(Math.abs(speed), throttle)
    const gear = getGear(speed)
    const lapTimeText = formatLapTime(lapTime)
    const bestLapText = bestLap === null ? '--:--.---' : formatLapTime(bestLap)

    if (telemetry.speedKmh !== this.lastSpeed) {
      this.speedValue.textContent = String(telemetry.speedKmh)
      this.lastSpeed = telemetry.speedKmh
    }
    if (telemetry.rpm !== this.lastRpm) {
      this.rpmValue.textContent = String(telemetry.rpm)
      this.tachFill.style.transform = `scaleX(${telemetry.rpmRatio})`
      this.updateShiftLights(this.shiftLights, telemetry.rpmRatio)
      this.updateShiftLights(this.wheelShiftLights, telemetry.rpmRatio)
      this.lastRpm = telemetry.rpm
    }
    if (gear !== this.lastGear) {
      this.gearValue.textContent = gear
      this.lastGear = gear
    }
    this.throttleFill.style.transform = `scaleX(${clamp(throttle, 0, 1)})`
    this.brakeFill.style.transform = `scaleX(${clamp(brake, 0, 1)})`
    const grip = clamp(1 - slip, 0, 1)
    this.gripValue.textContent = `GRIP ${Math.round(grip * 100)}%`
    this.gripFill.style.transform = `scaleX(${grip})`
    this.lapValue.textContent = String(lap)
    if (lapTimeText !== this.lastLapTime) {
      this.lapTimeValue.textContent = lapTimeText
      this.lastLapTime = lapTimeText
    }
    if (bestLapText !== this.lastBestLap) {
      this.bestLapValue.textContent = bestLapText
      this.lastBestLap = bestLapText
    }
  }
}
