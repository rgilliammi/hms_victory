// Keep the forward knees and the passage grid on the same footprint.
export function bittStations(put) {
  for (const x of [16.6, 18.8]) for (const z of [-1.2, 1.2]) put(x, z)
}

// Top of the standard measured above the planking, in metres.
export const standardProfile = [
  [0.21, 1.09],
  [0.374, 1.09],
  [0.434, 1.035],
  [0.451, 0.822],
  [0.486, 0.646],
  [0.553, 0.51],
  [0.644, 0.409],
  [0.765, 0.332],
  [0.92, 0.286],
  [1.122, 0.255],
  [1.42, 0.244],
  [1.51, 0.19],
]
