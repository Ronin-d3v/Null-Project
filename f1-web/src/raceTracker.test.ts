import { describe, expect, it } from 'vitest'
import { RaceTracker } from './raceTracker'

function trackerAtStart(): RaceTracker {
  const tracker = new RaceTracker(40)
  tracker.reset(0)
  return tracker
}

describe('RaceTracker', () => {
  it('counts one lap only after all sectors are passed forward', () => {
    const tracker = trackerAtStart()
    expect([5, 15, 25, 35, 0].map((progress) => tracker.update(progress))).toEqual([
      false,
      false,
      false,
      false,
      true,
    ])
    expect(tracker.update(5)).toBe(false)
  })

  it('does not count reverse crossing as a lap', () => {
    const tracker = trackerAtStart()
    expect(tracker.update(35)).toBe(false)
    expect(tracker.update(0)).toBe(false)
  })

  it('invalidates progress after a track cut', () => {
    const tracker = trackerAtStart()
    expect(tracker.update(25)).toBe(false)
    expect(tracker.update(35)).toBe(false)
    expect(tracker.update(0)).toBe(false)
  })

  it('requires forward movement again after a reversal', () => {
    const tracker = trackerAtStart()
    for (const progress of [15, 25, 35, 39, 35]) tracker.update(progress)
    expect(tracker.update(0)).toBe(false)
  })

  it('rejects invalid track lengths', () => {
    expect(() => new RaceTracker(0)).toThrow('positive track length')
  })
})
