// Rows flank the hatchways in the 2019 and 2022 upper deck tours. Locations
// are interpretations at actual beam stations, clear of capstan bars, the
// cabin partitions, the galley and fittings in the passage grid.
export function pillarStations(put, capstanBed = true) {
  for (const [floor, overhead, first, last, indices] of [
    [5.1, 7.25, -29.4, 0.2, [8, 9, 10, 11, 12, 13, 14, 15]],
    [5.1, 7.25, 12.8, 24.8, [1, 2]],
    [2.9, 5.1, -28.2, 25.4, [...(capstanBed ? [8, 10] : []), 11, 12, 14, 17, 24]],
    [0.62, 2.9, -26.8, 25.4, [10, 11, 13, 14]],
  ]) {
    const pitch = (last - first) / Math.floor((last - first) / 1.7)
    for (const i of indices) {
      for (const z of [-1.47, 1.47]) put(first + i * pitch, z, floor, overhead)
    }
  }
}
