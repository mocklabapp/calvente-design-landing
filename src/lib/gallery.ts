/** The view index after moving `delta` steps from `index`, wrapping around both ends. */
export function stepView(index: number, delta: number, total: number): number {
  return (((index + delta) % total) + total) % total;
}
