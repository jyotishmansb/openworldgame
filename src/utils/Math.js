export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2D = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (min, max) => Math.floor(min + Math.random() * (max - min + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
}

export function lerpAngle(a, b, t) {
    return normAngle(a + normAngle(b - a) * clamp(t, 0, 1));
}

export function distToSeg2D(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 0.00001) return Math.hypot(px - ax, pz - az);
    const t = clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

