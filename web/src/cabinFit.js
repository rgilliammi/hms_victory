// Keep the original aft edge and move the forward end clear of the mizzen.
export const fitLeaf = (x) => (x <= -20.9 ? x : -20.9 + (x + 20.9) * 0.68)
export const leafEnd = fitLeaf(-19.7)
export const leafWidth = leafEnd + 23.3
export const leafCenter = leafEnd - leafWidth / 2
export const frameZ = -2.425
