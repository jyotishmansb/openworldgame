import {
    ISLAND_CENTER, BRIDGE_Z, WEST_ISLAND_CENTER, WEST_BRIDGE_Z, RIVER_WATER_Y
} from '../config/constants.js';
import { clamp, lerp } from '../utils/Math.js';

export function getRiverShoreX(z) {
    return 322.0
        + Math.sin(z * 0.021) * 5.4
        + Math.cos(z * 0.052 + 1.1) * 2.9
        + Math.sin(z * 0.115 + 0.4) * 1.15;
}

export function getIslandCoastRadius(ang) {
    return 184.0
        + Math.sin(ang * 3.0 + 0.6) * 14.0
        + Math.cos(ang * 5.0 - 0.9) * 9.0
        + Math.sin(ang * 7.0 + 1.4) * 4.5;
}

export function getIslandTerrainHeight(x, z) {
    const dx = x - ISLAND_CENTER.x;
    const dz = z - ISLAND_CENTER.z;
    const dist = Math.hypot(dx, dz);
    const ang = Math.atan2(dz, dx);
    const coastR = getIslandCoastRadius(ang);

    const apDx = Math.max(0, Math.abs(x - 690) - 170);
    const apDz = Math.max(0, Math.abs(z + 225) - 62);
    const apCoastDist = Math.hypot(apDx, apDz) - 18;

    const relCoast = Math.max(coastR - dist, -apCoastDist);
    if (relCoast <= -28) return RIVER_WATER_Y - 1.8;

    const tShore = clamp((relCoast + 24) / 48, 0, 1);
    const smoothShore = tShore * tShore * (3 - 2 * tShore);
    let h = lerp(RIVER_WATER_Y - 1.8, 1.55, smoothShore);

    const inlandFade = clamp(relCoast / 35, 0, 1);
    const hillNE = Math.exp(-((x - 792) * (x - 792) + (z + 132) * (z + 132)) / 2400) * 5.2;
    const hillSE = Math.exp(-((x - 825) * (x - 825) + (z - 75) * (z - 75)) / 2600) * 3.8;
    const micro = (Math.sin(x * 0.045 + z * 0.038) * 0.35 + Math.cos(x * 0.09 - z * 0.07) * 0.16) * inlandFade;
    h += hillNE + hillSE + micro;

    const flattenTo = (targetH, mask) => {
        h = lerp(h, targetH, clamp(mask, 0, 1));
    };

    if (x >= 505 && x <= 875 && z >= -298 && z <= -155) {
        const mx = 1 - clamp((Math.abs(x - 690) - 165) / 18, 0, 1);
        const mz = 1 - clamp((Math.abs(z + 226) - 58) / 14, 0, 1);
        flattenTo(1.65, mx * mz * 0.99);
    }

    if (x >= 488 && x <= 842) {
        const dzRoad = Math.abs(z - BRIDGE_Z);
        if (dzRoad < 11) {
            const m = 1 - clamp((dzRoad - 5.5) / 5.5, 0, 1);
            flattenTo(1.55, m * 0.96);
        }
    }
    if (z >= -184 && z <= 135) {
        const dx1 = Math.abs(x - 620);
        if (dx1 < 10) flattenTo(1.55, (1 - clamp((dx1 - 5.0) / 5.0, 0, 1)) * 0.94);
    }
    if (z >= -184 && z <= 125) {
        const dx2 = Math.abs(x - 750);
        if (dx2 < 10) flattenTo(1.55, (1 - clamp((dx2 - 5.0) / 5.0, 0, 1)) * 0.94);
    }
    const dMansion = Math.hypot(x - 792, z + 132);
    if (dMansion < 26) {
        flattenTo(6.4, (1 - clamp((dMansion - 14) / 12, 0, 1)) * 0.96);
    }
    const flatPads = [
        { px: 760, pz: 78, r: 22, y: 1.6 },
        { px: 705, pz: 48, r: 16, y: 1.6 },
        { px: 560, pz: -125, r: 22, y: 1.6 },
        { px: 665, pz: -115, r: 24, y: 1.6 },
        { px: 695, pz: -16, r: 26, y: 1.55 },
        { px: 832, pz: -48, r: 20, y: 1.85 }
    ];
    for (const fp of flatPads) {
        const dp = Math.hypot(x - fp.px, z - fp.pz);
        if (dp < fp.r) {
            flattenTo(fp.y, (1 - clamp((dp - fp.r * 0.6) / (fp.r * 0.4), 0, 1)) * 0.95);
        }
    }
    return h;
}

export function getWestIslandCoastRadius(ang) {
    return 162.0
        + Math.cos(ang * 2.0 + 0.4) * 16.0
        + Math.sin(ang * 4.0 - 0.7) * 10.0
        + Math.cos(ang * 6.0 + 1.2) * 5.0;
}

export function getWestIslandTerrainHeight(x, z) {
    const dx = x - WEST_ISLAND_CENTER.x;
    const dz = z - WEST_ISLAND_CENTER.z;
    const dist = Math.hypot(dx, dz);
    const ang = Math.atan2(dz, dx);
    const coastR = getWestIslandCoastRadius(ang);
    const relCoast = coastR - dist;
    if (relCoast <= -26) return RIVER_WATER_Y - 2.0;

    const tShore = clamp((relCoast + 22) / 44, 0, 1);
    const smoothShore = tShore * tShore * (3 - 2 * tShore);
    let h = lerp(RIVER_WATER_Y - 2.0, 2.2, smoothShore);

    const inlandFade = clamp(relCoast / 30, 0, 1);
    const fortBluff = Math.exp(-((x + 740) * (x + 740) + (z - 120) * (z - 120)) / 2200) * 5.8;
    const windRidge = Math.exp(-((x + 720) * (x + 720) + (z + 60) * (z + 60)) / 2500) * 4.4;
    const micro = (Math.cos(x * 0.05 - z * 0.04) * 0.4 + Math.sin(x * 0.1 + z * 0.08) * 0.18) * inlandFade;
    h += fortBluff + windRidge + micro;

    if (x >= -790 && x <= -492 && Math.abs(z - WEST_BRIDGE_Z) < 10) {
        const m = 1 - clamp((Math.abs(z - WEST_BRIDGE_Z) - 5.2) / 4.8, 0, 1);
        h = lerp(h, 2.1, m * 0.95);
    }
    if (z >= -105 && z <= 155 && Math.abs(x + 620) < 9.5) {
        const m = 1 - clamp((Math.abs(x + 620) - 4.8) / 4.7, 0, 1);
        h = lerp(h, 2.1, m * 0.94);
    }
    const pads = [
        { px: -740, pz: 120, r: 22, y: 7.4 },
        { px: -720, pz: -60, r: 24, y: 6.2 },
        { px: -535, pz: -20, r: 24, y: 1.6 },
        { px: -560, pz: 115, r: 22, y: 1.4 },
        { px: -795, pz: 30, r: 18, y: 2.0 },
        { px: -625, pz: 10, r: 18, y: 2.1 }
    ];
    for (const fp of pads) {
        const dp = Math.hypot(x - fp.px, z - fp.pz);
        if (dp < fp.r) h = lerp(h, fp.y, (1 - clamp((dp - fp.r * 0.55) / (fp.r * 0.45), 0, 1)) * 0.95);
    }
    return h;
}

export function getRiverTerrainHeight(x, z) {
    if (x > 395) return getIslandTerrainHeight(x, z);
    if (x < -385) return getWestIslandTerrainHeight(x, z);
    if (x <= -288.5) {
        const tWest = clamp((-288.5 - x) / 36, 0, 1);
        return lerp(0, RIVER_WATER_Y - 1.5, tWest * tWest * (3 - 2 * tWest));
    }
    if (x <= 288.5) return 0;

    const shoreX = getRiverShoreX(z);
    const tBank = clamp((x - 288.5) / Math.max(14, shoreX - 288.5), 0, 1);
    const smoothSlope = tBank * tBank * (3 - 2 * tBank);
    let h = lerp(0, RIVER_WATER_Y, smoothSlope);

    if (x > shoreX) {
        const tDeep = clamp((x - shoreX) / 24.0, 0, 1);
        h -= tDeep * 1.45;
    }

    const n1 = Math.sin(x * 0.11 + z * 0.07) * Math.cos(x * 0.06 - z * 0.09);
    const n2 = Math.sin(x * 0.24 - z * 0.19) * 0.5;
    const edgeFade = clamp((x - 288.5) / 5.0, 0, 1);
    h += (n1 * 0.18 + n2 * 0.08) * edgeFade;

    const barWave = Math.sin(z * 0.042 + 0.8) * 0.5 + 0.5;
    const barDist = Math.abs(x - (shoreX - 3.5));
    if (barDist < 6.5) {
        const barFalloff = 1 - barDist / 6.5;
        h += barFalloff * barFalloff * barWave * 0.36;
    }

    for (const gz of [-150, 0, 150]) {
        const dz = Math.abs(z - gz);
        if (dz < 6.5 && x < 316) {
            const trackMask = 1 - clamp((dz - 2.5) / 4.0, 0, 1);
            const tRamp = clamp((x - 288.5) / 22.0, 0, 1);
            const rampH = lerp(0, RIVER_WATER_Y + 0.24, tRamp);
            const rut = (Math.abs(dz - 1.35) < 0.75) ? -0.045 : 0;
            h = lerp(h, rampH + rut, trackMask * 0.85);
        }
    }
    return h;
}

