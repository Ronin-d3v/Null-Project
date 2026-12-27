const SECTOR_COUNT = 4
const ALL_SECTORS = (1 << SECTOR_COUNT) - 1
const BACKWARD_TOLERANCE = 0.5

export class RaceTracker {
  private previousProgress: number | null = null
  private lastSector = 0
  private sectors = 0
  private distance = 0
  private readonly totalLength: number

  constructor(totalLength: number) {
    this.totalLength = totalLength
    if (!Number.isFinite(totalLength) || totalLength <= 0) {
      throw new Error('Race tracker needs a positive track length')
    }
  }

  reset(progress = 0): void {
    this.previousProgress = progress
    this.lastSector = this.getSector(progress)
    this.sectors = 1 << this.lastSector
    this.distance = 0
  }

  update(progress: number): boolean {
    if (!Number.isFinite(progress)) return false
    if (this.previousProgress === null) {
      this.reset(progress)
      return false
    }

    let delta = progress - this.previousProgress
    if (delta > this.totalLength / 2) delta -= this.totalLength
    if (delta < -this.totalLength / 2) delta += this.totalLength
    this.previousProgress = progress

    const sector = this.getSector(progress)
    const sectorChanged = sector !== this.lastSector
    if (delta < -BACKWARD_TOLERANCE || (sectorChanged && delta < 0)) {
      this.lastSector = sector
      this.sectors = 1 << sector
      this.distance = 0
      return false
    }

    if (!sectorChanged) {
      this.distance = Math.max(0, this.distance + delta)
      return false
    }

    const forwardSector = (this.lastSector + 1) % SECTOR_COUNT
    if (delta <= 0 || sector !== forwardSector) {
      this.lastSector = sector
      this.sectors = 1 << sector
      this.distance = 0
      return false
    }

    this.lastSector = sector
    this.sectors |= 1 << sector
    this.distance += delta
    if (this.sectors === ALL_SECTORS && this.distance >= this.totalLength) {
      this.sectors = 1 << sector
      this.distance = 0
      return true
    }
    return false
  }

  private getSector(progress: number): number {
    const wrapped = ((progress % this.totalLength) + this.totalLength) % this.totalLength
    return Math.min(
      SECTOR_COUNT - 1,
      Math.floor((wrapped / this.totalLength) * SECTOR_COUNT)
    )
  }
}
