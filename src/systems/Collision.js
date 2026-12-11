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

    if (state.towerWalls) {
        const ey = ent.y || 0;
        for (let i = 0; i < state.towerWalls.length; i++) {
            const tw = state.towerWalls[i];
            if (ey < tw.minY || ey > tw.maxY) continue;
            const cx = clamp(ent.x, tw.minX, tw.maxX);
            const cz = clamp(ent.z, tw.minZ, tw.maxZ);
            const dx = ent.x - cx;
            const dz = ent.z - cz;
            const dSq = dx * dx + dz * dz;
            if (dSq >= r * r) continue;
            const d = Math.sqrt(dSq) || 0.001;
            const nx = dx / d;
            const nz = dz / d;
            ent.x += nx * (r - d);
            ent.z += nz * (r - d);
            const dot = (ent.vx || 0) * nx + (ent.vz || 0) * nz;
            if (dot < 0) {
                ent.vx -= nx * dot;
                ent.vz -= nz * dot;
            }
        }
    }
}

export function pushAircraftOutOfBuildings(a, r) {
    if (!a) return 0;
    let maxImpact = 0;

    // Stadium walls (up to ~16m height)
    if (state.stadiums && a.y < 16) {
        for (let i = 0; i < state.stadiums.length; i++) {
            const s = state.stadiums[i];
            const dx = a.x - s.x, dz = a.z - s.z;
            const dSq = dx * dx + dz * dz;
            const maxR = s.outerR + r;
            const minR = Math.max(0.5, s.innerR - r);
            if (dSq < maxR * maxR && dSq > minR * minR) {
                const d = Math.sqrt(dSq) || 0.001;
                const midR = (s.innerR + s.outerR) * 0.5;
                const targetR = d >= midR ? maxR : minR;
                const nx = dx / d, nz = dz / d;
                a.x = s.x + nx * targetR;
                a.z = s.z + nz * targetR;
                const sign = d >= midR ? 1 : -1;
                const dot = (a.vx * nx + a.vz * nz) * sign;
                if (dot < 0) {
                    maxImpact = Math.max(maxImpact, -dot);
                    a.vx -= nx * sign * dot * 1.15;
                    a.vz -= nz * sign * dot * 1.15;
                    a.speed *= 0.55;
                }
            }
        }
    }

    // Active Land Grab compound walls during mission
    if (state.kabzaPlots) {
        for (let pi = 0; pi < state.kabzaPlots.length; pi++) {
            const plot = state.kabzaPlots[pi];
            if (!plot || !plot.wallSections) continue;
            for (let si = 0; si < plot.wallSections.length; si++) {
                const sec = plot.wallSections[si];
                if (!sec || sec.destroyed || sec.builtStage < 1) continue;
                const wallTop = (sec.wy || 0) + (sec.builtStage >= 2 ? 3.4 : 1.8);
                if (a.y >= wallTop + 0.5) continue;
                const hw = (sec.axis === 'x' ? sec.len * 0.5 : 0.4);
                const hd = (sec.axis === 'z' ? sec.len * 0.5 : 0.4);
                const cx = clamp(a.x, sec.wx - hw, sec.wx + hw);
                const cz = clamp(a.z, sec.wz - hd, sec.wz + hd);
                const dx = a.x - cx, dz = a.z - cz;
                const dSq = dx * dx + dz * dz;
                if (dSq < r * r) {
                    const d = Math.sqrt(dSq) || 0.001;
                    const nx = dx / d, nz = dz / d;
                    a.x += nx * (r - d);
                    a.z += nz * (r - d);
                    const dot = a.vx * nx + a.vz * nz;
                    if (dot < 0) {
                        maxImpact = Math.max(maxImpact, -dot);
                        a.vx -= nx * dot * 1.15;
                        a.vz -= nz * dot * 1.15;
                        a.speed *= 0.5;
                    }
                }
            }
        }
    }

    if (!state.buildingGrid) return maxImpact;
    const gx0 = Math.floor(a.x / BUILDING_GRID_CELL);
    const gz0 = Math.floor(a.z / BUILDING_GRID_CELL);
    const seen = new Set();

    for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
            const cell = state.buildingGrid.get(((gx0 + ox) << 16) ^ (gz0 + oz));
            if (!cell) continue;
            for (let i = 0; i < cell.length; i++) {
                const b = cell[i];
                if (seen.has(b)) continue;
                seen.add(b);
                if (b.disabled || b.vehOnly) continue;

                const topY = b.topY !== undefined ? b.topY : 20;
                if (a.y >= topY + 0.6) continue;

                const cx = clamp(a.x, b.x - b.hw, b.x + b.hw);
                const cz = clamp(a.z, b.z - b.hd, b.z + b.hd);
                const dx = a.x - cx, dz = a.z - cz;
                const dSq = dx * dx + dz * dz;
                if (dSq < r * r) {
                    // Allow resting on top of flat roofs if descending right onto the roof
                    if (a.y >= topY - 1.1 && a.vy <= 0 && Math.abs(a.x - b.x) < b.hw + r * 0.35 && Math.abs(a.z - b.z) < b.hd + r * 0.35) {
                        a.y = topY + 0.05;
                        a.vy = Math.max(0, a.vy);
                        continue;
                    }
                    if (b.isWestSkyscraper) a._hitSkyscraper = true;
                    const d = Math.sqrt(dSq) || 0.001;
                    const nx = dx / d, nz = dz / d;
                    a.x += nx * (r - d);
                    a.z += nz * (r - d);
                    const dot = a.vx * nx + a.vz * nz;
                    if (dot < 0) {
                        maxImpact = Math.max(maxImpact, -dot);
                        a.vx -= nx * dot * 1.15;
                        a.vz -= nz * dot * 1.15;
                        a.speed *= 0.45;
                        if (Math.abs(dot) > 10) {
                            sfx.crash(false);
                            state.shake = Math.max(state.shake, 0.3);
                        }
                    }
                }
            }
        }
    }
    return maxImpact;
}

export function pushOutOfVehicles(ent, r = 0.55) {
    if (!ent) return;
    if (state.vehicles) {
        for (let i = 0; i < state.vehicles.length; i++) {
            const v = state.vehicles[i];
            if (!v || !v.spec) continue;
            if (Math.abs((ent.y || 0) - (v.y || 0)) > 2.6) continue;
            const dx = ent.x - v.x;
            const dz = ent.z - v.z;
            const maxR = (v.spec.radius || 2.5) + r + 1.5;
            if (dx * dx + dz * dz > maxR * maxR) continue;

            const sinY = Math.sin(v.yaw || 0);
            const cosY = Math.cos(v.yaw || 0);
            const localX = dx * cosY - dz * sinY;
            const localZ = dx * sinY + dz * cosY;
            const hw = v.spec.halfW || 1.0;
            const hl = v.spec.halfL || 2.0;

            const cx = clamp(localX, -hw, hw);
            const cz = clamp(localZ, -hl, hl);
            const lx = localX - cx;
            const lz = localZ - cz;
            const dSq = lx * lx + lz * lz;
            if (dSq >= r * r) continue;

            let nlx = 0, nlz = 0, push = 0;
            if (dSq > 1e-6) {
                const d = Math.sqrt(dSq);
                nlx = lx / d;
                nlz = lz / d;
                push = r - d;
            } else {
                const penX = hw - Math.abs(localX);
                const penZ = hl - Math.abs(localZ);
                if (penX < penZ) {
                    nlx = localX >= 0 ? 1 : -1;
                    push = penX + r;
                } else {
                    nlz = localZ >= 0 ? 1 : -1;
                    push = penZ + r;
                }
            }

            const nx = nlx * cosY + nlz * sinY;
            const nz = -nlx * sinY + nlz * cosY;
            ent.x += nx * push;
            ent.z += nz * push;
            const dot = (ent.vx || 0) * nx + (ent.vz || 0) * nz;
            if (dot < 0) {
                ent.vx -= nx * dot;
                ent.vz -= nz * dot;
            }
        }
    }

    pushOutOfAircraft(ent, r, false);
}

export function pushOutOfAircraft(ent, r = 0.55, isVeh = false) {
    if (!ent || !state.aircraft) return;
    for (let i = 0; i < state.aircraft.length; i++) {
        const a = state.aircraft[i];
        if (!a || !a.spec || a.dead) continue;
        if (Math.abs((ent.y || 0) - (a.y || 0)) > 3.5) continue;
        const dx = ent.x - a.x;
        const dz = ent.z - a.z;
        const ar = (a.spec.radius || 3.5) * 0.82 + r;
        const dSq = dx * dx + dz * dz;
        if (dSq >= ar * ar) continue;
        const d = Math.sqrt(dSq) || 0.001;
        const nx = dx / d;
        const nz = dz / d;
        ent.x += nx * (ar - d);
        ent.z += nz * (ar - d);
        const dot = (ent.vx || 0) * nx + (ent.vz || 0) * nz;
        if (dot < 0) {
            const bounce = isVeh ? 1.15 : 1.0;
            ent.vx -= nx * dot * bounce;
            ent.vz -= nz * dot * bounce;
            if (isVeh && Math.abs(dot) > 10) {
                sfx.crash(false);
                state.shake = Math.max(state.shake, 0.3);
            }
        }
    }
}

export function sampleFlyoverSurface(x, z, curY) {
    if (x >= WEST_BRIDGE_START_X - 2 && x <= WEST_BRIDGE_END_X && Math.abs(z - WEST_BRIDGE_Z) <= WEST_BRIDGE_W / 2 - 0.1) {
        let h = WEST_BRIDGE_DECK_Y, onRamp = false, slope = 0;
        if (x > -315) {
            h = ((-280 - x) / 35) * WEST_BRIDGE_DECK_Y;
            onRamp = true; slope = -WEST_BRIDGE_DECK_Y / 35;
        } else if (x < -465) {
            const tx = clamp((-465 - x) / 35, 0, 1);
            h = lerp(WEST_BRIDGE_DECK_Y, 2.1, tx);
            onRamp = true; slope = x < -500 ? 0 : (WEST_BRIDGE_DECK_Y - 2.1) / 35;
        }
        const tol = (x < -465) ? 2.6 : 2.2;
        if (curY >= h - tol) return { h, onRamp, axis: 'x', slope, onBridge: true };
    }

    if (x >= BRIDGE_START_X && x <= BRIDGE_END_X + 2 && Math.abs(z - BRIDGE_Z) <= BRIDGE_W / 2 - 0.1) {
        let h = BRIDGE_DECK_Y, onRamp = false, slope = 0;
        if (x < 315) {
            h = ((x - 280) / 35) * BRIDGE_DECK_Y;
            onRamp = true; slope = BRIDGE_DECK_Y / 35;
        } else if (x > 465) {
            const tx = clamp((x - 465) / 35, 0, 1);
            h = lerp(BRIDGE_DECK_Y, 1.55, tx);
            onRamp = true; slope = x > 500 ? 0 : (1.55 - BRIDGE_DECK_Y) / 35;
        }
        const tol = (x > 465) ? 2.6 : (onRamp ? 1.8 : 0.9);
        if (curY >= h - tol) return { h, onRamp, axis: 'x', slope, onBridge: true };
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

    if (state.towerSurfaces) {
        let bestH = -Infinity;
        let bestRes = null;
        for (let i = 0; i < state.towerSurfaces.length; i++) {
            const ts = state.towerSurfaces[i];
            if (x < ts.minX || x > ts.maxX || z < ts.minZ || z > ts.maxZ) continue;
            let h = ts.y0;
            let onRamp = false;
            let slope = 0;
            if (ts.axis === 'x') {
                const t = clamp((x - ts.minX) / Math.max(0.01, ts.maxX - ts.minX), 0, 1);
                h = ts.dir > 0 ? lerp(ts.y0, ts.y1, t) : lerp(ts.y1, ts.y0, t);
                onRamp = true;
                slope = (ts.y1 - ts.y0) / Math.max(0.01, ts.maxX - ts.minX);
            } else if (ts.axis === 'z') {
                const t = clamp((z - ts.minZ) / Math.max(0.01, ts.maxZ - ts.minZ), 0, 1);
                h = ts.dir > 0 ? lerp(ts.y0, ts.y1, t) : lerp(ts.y1, ts.y0, t);
                onRamp = true;
                slope = (ts.y1 - ts.y0) / Math.max(0.01, ts.maxZ - ts.minZ);
            }
            if (curY >= h - 1.8 && h > bestH) {
                bestH = h;
                bestRes = { h, onRamp, onTower: true, axis: ts.axis || null, slope };
            }
        }
        if (bestRes) return bestRes;
    }

    return { h: getRiverTerrainHeight(x, z), onRamp: false, axis: null, slope: 0 };
}

