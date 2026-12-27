export type Pedal = 'gas' | 'brake'

export function isPedalPressed(
  pointerPedals: ReadonlyMap<number, Pedal>,
  keyboardPedals: ReadonlySet<Pedal>,
  pedal: Pedal
): boolean {
  return keyboardPedals.has(pedal) || [...pointerPedals.values()].includes(pedal)
}
