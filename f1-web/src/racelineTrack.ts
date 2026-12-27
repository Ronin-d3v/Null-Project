import { TrackPath } from './track'

export type RacelineGeoFrame = [number, number, number, number, number]

export interface RacelineCircuitData {
  name: string
  trackWidthMetres: number
  corridorExaggeration: number
  racingLineLengthMetres: number
  geoFrame: RacelineGeoFrame
  racingLine: {
    lon: number[]
    lat: number[]
    elevationMetres: number[]
  }
  scenePath?: [number, number, number][]
}

export function projectRacelinePoint(
  lon: number,
  lat: number,
  elevation: number,
  geoFrame: RacelineGeoFrame
): [number, number, number] {
  const [lon0, lat0, x0, z0, metresPerLon] = geoFrame
  return [
    x0 + (lon - lon0) * metresPerLon,
    elevation,
    z0 - (lat - lat0) * 111320,
  ]
}

export function createRacelineTrack(data: RacelineCircuitData): TrackPath {
  const { lon, lat, elevationMetres } = data.racingLine
  if (lon.length !== lat.length || lon.length !== elevationMetres.length) {
    throw new Error('Raceline racing-line arrays must have equal lengths')
  }
  if (lon.length < 3) throw new Error('Raceline track needs at least three points')

  const points: [number, number][] = []
  const elevations: number[] = []
  for (let index = 0; index < lon.length; index += 1) {
    const [x, y, z] = projectRacelinePoint(
      lon[index],
      lat[index],
      elevationMetres[index],
      data.geoFrame
    )
    points.push([x, z])
    elevations.push(y)
  }

  return new TrackPath({
    name: data.name,
    width: data.trackWidthMetres * data.corridorExaggeration,
    length: data.racingLineLengthMetres,
    points,
    elevationMetres: elevations,
  })
}
