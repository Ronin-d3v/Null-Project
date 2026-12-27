import { describe, expect, it } from 'vitest'
import racelineJson from '../public/data/raceline-silverstone.json'
import { createRacelineTrack, projectRacelinePoint } from './racelineTrack'
import type { RacelineCircuitData } from './racelineTrack'

const data = racelineJson as unknown as RacelineCircuitData

describe('Raceline track adapter', () => {
  it('projects geographic coordinates into the scene frame', () => {
    const point = projectRacelinePoint(-1.0218446, 52.069647, 12.32, data.geoFrame)
    expect(point[0]).toBeCloseTo(-347.1393, 3)
    expect(point[1]).toBe(12.32)
    expect(point[2]).toBeCloseTo(175.47216, 3)
  })

  it('aligns the published racing line with the authored scene path', () => {
    if (!data.scenePath) throw new Error('Missing scene path')
    let maximumDistance = 0
    for (let index = 0; index < data.racingLine.lon.length; index += 1) {
      const [x, , z] = projectRacelinePoint(
        data.racingLine.lon[index],
        data.racingLine.lat[index],
        data.racingLine.elevationMetres[index],
        data.geoFrame
      )
      const scenePoint = data.scenePath[(index + 1282) % data.scenePath.length]
      maximumDistance = Math.max(maximumDistance, Math.hypot(x - scenePoint[0], z - scenePoint[2]))
    }
    expect(maximumDistance).toBeLessThan(0.5)
  })

  it('keeps elevation and starts at the start/finish straight', () => {
    const path = createRacelineTrack(data)
    const start = path.getStartPose()
    expect(path.getFrames()).toHaveLength(2326)
    expect(path.data.width).toBeCloseTo(23.4)
    expect(start.position[0]).toBeCloseTo(-347.1393, 3)
    expect(start.position[1]).toBeCloseTo(12.38)
    expect(start.position[2]).toBeCloseTo(175.47216, 3)
    expect(path.getTotalLength()).toBeGreaterThan(5000)
    expect(path.getTotalLength()).toBeLessThan(6500)
    expect(path.getFrames().some((frame) => frame.y > 13)).toBe(true)
  })

  it('rejects mismatched racing-line arrays', () => {
    const invalid = {
      ...data,
      racingLine: { ...data.racingLine, lat: data.racingLine.lat.slice(1) },
    }
    expect(() => createRacelineTrack(invalid)).toThrow('equal lengths')
  })
})
