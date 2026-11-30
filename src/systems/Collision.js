import {
    BUILDING_GRID_CELL, BRIDGE_Z, BRIDGE_START_X, BRIDGE_END_X, BRIDGE_DECK_Y, BRIDGE_W,
    WEST_BRIDGE_Z, WEST_BRIDGE_START_X, WEST_BRIDGE_END_X, WEST_BRIDGE_DECK_Y, WEST_BRIDGE_W
} from '../config/constants.js';
import { clamp, lerp } from '../utils/Math.js';
import { state } from '../core/State.js';
import { sfx } from './Audio.js';
import { getRiverTerrainHeight } from './Terrain.js';

let _tipperCrashHandler = null;
export function setTipperCrashHandler(fn) {
    _tipperCrashHandler = fn;
}

let _shopImpactHandler = null;
export function setShopImpactHandler(fn) {
    _shopImpactHandler = fn;
}

export function buildBuildingSpatialGrid() {
    state.buildingGrid = new Map();
    for (const b of state.buildings) {
        const minGx = Math.floor((b.x - b.hw - 4) / BUILDING_GRID_CELL);
        const maxGx = Math.floor((b.x + b.hw + 4) / BUILDING_GRID_CELL);
        const minGz = Math.floor((b.z - b.hd - 4) / BUILDING_GRID_CELL);
        const maxGz = Math.floor((b.z + b.hd + 4) / BUILDING_GRID_CELL);
        for (let gx = minGx; gx <= maxGx; gx++) {
            for (let gz = minGz; gz <= maxGz; gz++) {
                const key = (gx << 16) ^ gz;
                let cell = state.buildingGrid.get(key);
                if (!cell) { cell = []; state.buildingGrid.set(key, cell); }
                cell.push(b);
            }
        }
    }
}

export function pointInsideBuilding(x, z, r = 0.5) {
    if (state.stadiums) {
        for (let i = 0; i < state.stadiums.length; i++) {
            const s = state.stadiums[i];
            const dx = x - s.x, dz = z - s.z;
            const dSq = dx * dx + dz * dz;
            const maxR = s.outerR + r, minR = Math.max(0.5, s.innerR - r);
            if (dSq < maxR * maxR && dSq > minR * minR) {
                const inGate = (Math.abs(dx) < s.gateHalfW - r && Math.abs(dz) >= s.innerR - 1.0)
                    || (Math.abs(dz) < s.gateHalfW - r && Math.abs(dx) >= s.innerR - 1.0);
                if (!inGate) return true;
            }
        }
    }
    const gx = Math.floor(x / BUILDING_GRID_CELL);
    const gz = Math.floor(z / BUILDING_GRID_CELL);
    const cell = state.buildingGrid.get((gx << 16) ^ gz);
    if (!cell) return false;
    for (let i = 0; i < cell.length; i++) {
        const b = cell[i];
        if (b.disabled || b.vehOnly) continue;
        const cx = clamp(x, b.x - b.hw, b.x + b.hw);
        const cz = clamp(z, b.z - b.hd, b.z + b.hd);
        if (Math.hypot(x - cx, z - cz) < r) return true;
    }
    return false;
}

export function pointInBuilding(x, z) {
    return pointInsideBuilding(x, z, 0.5);
}

export function pushOutOfBuildings(ent, r, isPlayerVeh = false) {
    if (ent.x >= BRIDGE_START_X + 2 && ent.x <= BRIDGE_END_X - 2 && Math.abs(ent.z - BRIDGE_Z) < 7.5 && ent.y > 1.8) {
        const maxOff = 5.9 - r;
        const dz = ent.z - BRIDGE_Z;
        if (Math.abs(dz) > maxOff) {
            ent.z = BRIDGE_Z + Math.sign(dz) * maxOff;
            if (Math.sign(ent.vz) === Math.sign(dz)) ent.vz *= -0.25;
        }
    }
    if (ent.x >= WEST_BRIDGE_START_X + 2 && ent.x <= WEST_BRIDGE_END_X - 2 && Math.abs(ent.z - WEST_BRIDGE_Z) < 7.2 && ent.y > 2.2) {
        const maxOff = 5.6 - r;
        const dz = ent.z - WEST_BRIDGE_Z;
        if (Math.abs(dz) > maxOff) {
            ent.z = WEST_BRIDGE_Z + Math.sign(dz) * maxOff;
            if (Math.sign(ent.vz) === Math.sign(dz)) ent.vz *= -0.25;
        }
    }
    if (state.stadiums) {
        for (let i = 0; i < state.stadiums.length; i++) {
            const s = state.stadiums[i];
            const dx = ent.x - s.x, dz = ent.z - s.z;
            const dSq = dx * dx + dz * dz;
            const maxR = s.outerR + r;
            const minR = Math.max(0.5, s.innerR - r);
            if (dSq < maxR * maxR && dSq > minR * minR) {
                const d = Math.sqrt(dSq) || 0.001;
                const canFitGate = r < s.gateHalfW - 0.15;
                const inNSGate = canFitGate && Math.abs(dx) < s.gateHalfW && Math.abs(dz) >= s.innerR - 1.0;
                const inEWGate = canFitGate && Math.abs(dz) < s.gateHalfW && Math.abs(dx) >= s.innerR - 1.0;
                if (inNSGate) {
                    const limit = s.gateHalfW - r;
                    if (Math.abs(dx) > limit) {
                        ent.x = s.x + Math.sign(dx) * limit;
                        ent.vx = 0;
                    }
                } else if (inEWGate) {
                    const limit = s.gateHalfW - r;
                    if (Math.abs(dz) > limit) {
                        ent.z = s.z + Math.sign(dz) * limit;
                        ent.vz = 0;
                    }
                } else {
                    const midR = (s.innerR + s.outerR) * 0.5;
                    const targetR = d >= midR ? maxR : minR;
                    const nx = dx / d, nz = dz / d;
                    ent.x = s.x + nx * targetR;
                    ent.z = s.z + nz * targetR;
                    const sign = d >= midR ? 1 : -1;
                    const dot = (ent.vx * nx + ent.vz * nz) * sign;
                    if (dot < 0) {
                        ent.vx -= nx * sign * dot * 1.2;
                        ent.vz -= nz * sign * dot * 1.2;
                        if (isPlayerVeh && Math.abs(dot) > 13) {
                            sfx.crash(false);
                            state.shake = Math.max(state.shake, 0.35);
                            if (ent.kind !== 'jcb' && ent.kind !== 'truck' && ent.kind !== 'tipper') ent.hp = Math.max(10, ent.hp - 5);
                            if (ent.kind === 'tipper' && ent.sandLoad > 0 && _tipperCrashHandler) _tipperCrashHandler(ent, 8, true);
                        }
                    }
                }
            }
        }
    }
    const gx = Math.floor(ent.x / BUILDING_GRID_CELL);
    const gz = Math.floor(ent.z / BUILDING_GRID_CELL);
    const cell = state.buildingGrid.get((gx << 16) ^ gz);
    if (!cell) return;
    const isVeh = isPlayerVeh || !!ent.spec;
    for (let i = 0; i < cell.length; i++) {
        const b = cell[i];
        if (b.disabled) continue;
        if (b.vehOnly && !isVeh) continue;
        const cx = clamp(ent.x, b.x - b.hw, b.x + b.hw);
        const cz = clamp(ent.z, b.z - b.hd, b.z + b.hd);
        const dx = ent.x - cx, dz = ent.z - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < r * r) {
            const d = Math.sqrt(dSq) || 0.001;
            const nx = dx / d, nz = dz / d;
            if (b.shop && isVeh && _shopImpactHandler) {
                if (_shopImpactHandler(b.shop, ent, nx, nz, d, r, isPlayerVeh)) continue;
            }
            ent.x += nx * (r - d);
            ent.z += nz * (r - d);
            const dot = ent.vx * nx + ent.vz * nz;
            if (dot < 0) {
                ent.vx -= nx * dot * 1.2;
                ent.vz -= nz * dot * 1.2;
                if (isPlayerVeh && Math.abs(dot) > 13) {
                    sfx.crash(false);
                    state.shake = Math.max(state.shake, 0.35);
                    if (ent.kind !== 'jcb' && ent.kind !== 'truck' && ent.kind !== 'tipper') ent.hp = Math.max(10, ent.hp - 5);
                    if (ent.kind === 'tipper' && ent.sandLoad > 0 && _tipperCrashHandler) _tipperCrashHandler(ent, 8, true);
                }
            }
        }
    }
}

export function sampleFlyoverSurface(x, z, curY) {
    if (x >= WEST_BRIDGE_START_X && x <= WEST_BRIDGE_END_X && Math.abs(z - WEST_BRIDGE_Z) <= WEST_BRIDGE_W / 2 - 0.3) {
        let h = WEST_BRIDGE_DECK_Y, onRamp = false, slope = 0;
        if (x > -315) {
            h = ((-280 - x) / 35) * WEST_BRIDGE_DECK_Y;
            onRamp = true; slope = -WEST_BRIDGE_DECK_Y / 35;
        } else if (x < -465) {
            h = lerp(WEST_BRIDGE_DECK_Y, 2.1, (-465 - x) / 35);
            onRamp = true; slope = (WEST_BRIDGE_DECK_Y - 2.1) / 35;
        }
        if (curY >= h - 2.2) return { h, onRamp, axis: 'x', slope, onBridge: true };
    }

    if (x >= BRIDGE_START_X && x <= BRIDGE_END_X && Math.abs(z - BRIDGE_Z) <= BRIDGE_W / 2 - 0.3) {
        let h = BRIDGE_DECK_Y, onRamp = false, slope = 0;
        if (x < 315) {
            h = ((x - 280) / 35) * BRIDGE_DECK_Y;
            onRamp = true; slope = BRIDGE_DECK_Y / 35;
        } else if (x > 465) {
            h = lerp(BRIDGE_DECK_Y, 1.55, (x - 465) / 35);
            onRamp = true; slope = (1.55 - BRIDGE_DECK_Y) / 35;
        }
        if (curY >= h - (onRamp ? 1.4 : 0.9)) return { h, onRamp, axis: 'x', slope, onBridge: true };
    }

    for (const f of state.flyovers) {
        const dx = x - f.x, dz = z - f.z;
        const lx = f.axis === 'x' ? dx : -dz;
        const lz = f.axis === 'x' ? dz : dx;
        if (Math.abs(lz) > f.deckW / 2 - 0.2) continue;

        const deckMin = 3 - f.deckLen / 2;
        const deckMax = 3 + f.deckLen / 2;
        const rampStart = deckMin - f.rampLen;

        if (lx >= rampStart && lx <= deckMin) {
            const h = ((lx - rampStart) / f.rampLen) * f.deckY;
            if (curY >= h - 1.2) return { h, onRamp: true, onFlyover: true, axis: f.axis, slope: f.deckY / f.rampLen };
        }
        if (lx > deckMin && lx <= deckMax && curY >= f.deckY - 0.9) {
            return { h: f.deckY, onRamp: false, onFlyover: true, axis: f.axis, slope: 0 };
        }
    }
    return { h: getRiverTerrainHeight(x, z), onRamp: false, axis: null, slope: 0 };
}

