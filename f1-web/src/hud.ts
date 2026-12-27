import { clamp } from './controlMath'
import { getGear, getTelemetry } from './telemetry'

function requiredElement<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}

export function formatLapTime(seconds: number): string {
  const safeSeconds = Math.max(0, seconds)
  const minutes = Math.floor(safeSeconds / 60)
  const remaining = safeSeconds - minutes * 60
  return `${String(minutes).padStart(2, '0')}:${remaining.toFixed(3).padStart(6, '0')}`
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
      this.shiftLights.forEach((light, index) => {
        light.classList.toggle('is-on', telemetry.rpmRatio >= (index + 1) / this.shiftLights.length)
      })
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
