import {
    ROADS, ROAD_HALF, WORLD_WEST, WORLD_EAST, WORLD_HALF,
    ISLAND_CENTER, BRIDGE_START_X, BRIDGE_END_X, BRIDGE_Z,
    WEST_ISLAND_CENTER, WEST_BRIDGE_START_X, WEST_BRIDGE_END_X, WEST_BRIDGE_Z
} from '../config/constants.js';
import { clamp, dist2D } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui, radarCtx, fullMapCtx } from './DOM.js';
import { getIslandCoastRadius, getWestIslandCoastRadius } from '../systems/Terrain.js';
import { keys, state } from '../core/State.js';

let _radarStaticCanvas = null;
const RADAR_ZOOM = 0.44;
const RADAR_WORLD_MIN_X = WORLD_WEST - 40;
const RADAR_WORLD_MAX_X = WORLD_EAST + 40;
const RADAR_WORLD_MIN_Z = -420;
const RADAR_WORLD_MAX_Z = 420;

function getRadarStaticCanvas() {
    if (_radarStaticCanvas) return _radarStaticCanvas;
    const c = document.createElement('canvas');
    c.width = Math.ceil((RADAR_WORLD_MAX_X - RADAR_WORLD_MIN_X) * RADAR_ZOOM);
    c.height = Math.ceil((RADAR_WORLD_MAX_Z - RADAR_WORLD_MIN_Z) * RADAR_ZOOM);
    const g = c.getContext('2d');
    const sx = (wx) => (wx - RADAR_WORLD_MIN_X) * RADAR_ZOOM;
    const sy = (wz) => (wz - RADAR_WORLD_MIN_Z) * RADAR_ZOOM;

    g.fillStyle = '#0f172a';
    g.fillRect(0, 0, c.width, c.height);

    // West channel water & Paschim Tapu island
    g.fillStyle = '#0284c7';
    g.fillRect(0, 0, sx(-302), c.height);
    g.fillStyle = '#7c2d12';
    g.strokeStyle = '#d97706';
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const r = getWestIslandCoastRadius(a);
        const ix = sx(WEST_ISLAND_CENTER.x + Math.cos(a) * r);
        const iy = sy(WEST_ISLAND_CENTER.z + Math.sin(a) * r);
        if (i === 0) g.moveTo(ix, iy); else g.lineTo(ix, iy);
    }
    g.closePath(); g.fill(); g.stroke();

    // East river sand & water & Dweep Nagar island
    const sandX = sx(295);
    const waterX = sx(325);
    g.fillStyle = '#d97706';
    g.fillRect(sandX, 0, Math.max(0, waterX - sandX), c.height);
    g.fillStyle = '#0284c7';
    g.fillRect(waterX, 0, Math.max(0, c.width - waterX), c.height);
    g.fillStyle = '#1e3a2f';
    g.strokeStyle = '#d4b483';
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        const r = getIslandCoastRadius(a);
        const ix = sx(ISLAND_CENTER.x + Math.cos(a) * r);
        const iy = sy(ISLAND_CENTER.z + Math.sin(a) * r);
        if (i === 0) g.moveTo(ix, iy); else g.lineTo(ix, iy);
    }
    g.closePath(); g.fill(); g.stroke();

    // Main city roads
    g.fillStyle = '#334155';
    for (const r of ROADS) {
        const rx = sx(r), ry = sy(r);
        g.fillRect(sx(-290), ry - ROAD_HALF * RADAR_ZOOM, sx(290) - sx(-290), ROAD_HALF * 2 * RADAR_ZOOM);
        g.fillRect(rx - ROAD_HALF * RADAR_ZOOM, sy(-305), ROAD_HALF * 2 * RADAR_ZOOM, (610) * RADAR_ZOOM);
    }

    // Bridges & island roads/airstrip
    g.fillStyle = '#475569';
    g.fillRect(sx(-788), sy(WEST_BRIDGE_Z) - 4.6 * RADAR_ZOOM, (788 - 500) * RADAR_ZOOM, 9.2 * RADAR_ZOOM);
    g.fillRect(sx(-620) - 4.3 * RADAR_ZOOM, sy(-100), 8.6 * RADAR_ZOOM, 250 * RADAR_ZOOM);
    g.fillStyle = '#dc2626';
    g.fillRect(sx(WEST_BRIDGE_START_X), sy(WEST_BRIDGE_Z) - 5.2 * RADAR_ZOOM, (WEST_BRIDGE_END_X - WEST_BRIDGE_START_X) * RADAR_ZOOM, 10.4 * RADAR_ZOOM);

    g.fillStyle = '#1e3a2f';
    g.fillRect(sx(505), sy(-298), 370 * RADAR_ZOOM, 145 * RADAR_ZOOM);
    g.fillStyle = '#475569';
    g.fillRect(sx(500), sy(BRIDGE_Z) - 4.8 * RADAR_ZOOM, (835 - 500) * RADAR_ZOOM, 9.6 * RADAR_ZOOM);
    g.fillRect(sx(620) - 4.4 * RADAR_ZOOM, sy(-182), 8.8 * RADAR_ZOOM, 310 * RADAR_ZOOM);
    g.fillRect(sx(750) - 4.4 * RADAR_ZOOM, sy(-182), 8.8 * RADAR_ZOOM, 300 * RADAR_ZOOM);
    g.fillStyle = '#334155';
    g.fillRect(sx(565), sy(-240), 275 * RADAR_ZOOM, 44 * RADAR_ZOOM);
    g.fillStyle = '#0f172a';
    g.fillRect(sx(532), sy(-279), 316 * RADAR_ZOOM, 22 * RADAR_ZOOM);
    g.fillRect(sx(541), sy(-256), 14 * RADAR_ZOOM, 74 * RADAR_ZOOM);

    _radarStaticCanvas = c;
    return c;
}

export function renderRadar(px, pz, pyaw) {
    if (state.islandDetailGroup) state.islandDetailGroup.visible = px > 150;
    if (state.westIslandDetailGroup) state.westIslandDetailGroup.visible = px < -150;
    const w = ui.radarCanvas.width, h = ui.radarCanvas.height;
    const cx = w / 2, cy = h / 2;
    const zoom = RADAR_ZOOM;

    radarCtx.fillStyle = '#0284c7';
    radarCtx.fillRect(0, 0, w, h);

    const staticImg = getRadarStaticCanvas();
    const drawX = cx + (RADAR_WORLD_MIN_X - px) * zoom;
    const drawY = cy + (RADAR_WORLD_MIN_Z - pz) * zoom;
    radarCtx.drawImage(staticImg, drawX, drawY);

    const toX = (wx) => cx + (wx - px) * zoom;
    const toY = (wz) => cy + (wz - pz) * zoom;
    if (state.aircraft) {
        radarCtx.fillStyle = '#fde047';
        for (const a of state.aircraft) {
            const ax = toX(a.x), ay = toY(a.z);
            if (Math.hypot(ax - cx, ay - cy) < cx - 5) radarCtx.fillRect(ax - 2.5, ay - 2.5, 5, 5);
        }
    }
    radarCtx.fillStyle = '#cbd5e1';
    radarCtx.fillRect(toX(BRIDGE_START_X), toY(BRIDGE_Z) - 5.5 * zoom, (BRIDGE_END_X - BRIDGE_START_X) * zoom, 11 * zoom);

    for (const lm of state.landmarks) {
        const lx = toX(lm.x), ly = toY(lm.z);
        if (Math.hypot(lx - cx, ly - cy) < cx - 4) {
            radarCtx.fillStyle = lm.color || '#facc15';
            radarCtx.beginPath();
            radarCtx.arc(lx, ly, 4.0, 0, Math.PI * 2);
            radarCtx.fill();
        }
    }

    radarCtx.fillStyle = '#ef4444';
    for (const bar of state.explodingBarrels) {
        if (bar.exploded) continue;
        const bx = toX(bar.x), by = toY(bar.z);
        if (Math.hypot(bx - cx, by - cy) < cx - 6) {
            radarCtx.fillRect(bx - 1.5, by - 1.5, 3, 3);
        }
    }

    for (const v of state.vehicles) {
        if (v === state.player.vehicle) continue;
        const vx = toX(v.x), vy = toY(v.z);
        if (Math.hypot(vx - cx, vy - cy) > cx - 6) continue;
        radarCtx.fillStyle = v.isSandRival ? '#ef4444' : (v.isPolicePatrol ? (v.friendlyTimer > 0 ? '#4ade80' : '#60a5fa') : (v.kind === 'jcb' || v.kind === 'truck' || v.kind === 'tipper' ? '#fb923c' : '#38bdf8'));
        const szR = v.isSandRival ? 3.5 : 2.5;
        radarCtx.fillRect(vx - szR, vy - szR, szR * 2, szR * 2);
    }

    for (const n of state.npcs) {
        if (n.state === 'DOWN' || n.role === 'ped') continue;
        const nx = toX(n.x), ny = toY(n.z);
        if (Math.hypot(nx - cx, ny - cy) > cx - 5) continue;
        radarCtx.fillStyle = n.role === 'cop' ? (n.friendlyTimer > 0 ? '#4ade80' : '#60a5fa') : '#f43f5e';
        radarCtx.beginPath(); radarCtx.arc(nx, ny, 2.5, 0, Math.PI * 2); radarCtx.fill();
    }

    for (const sz of state.sandZones) {
        const sx = toX(sz.x), sy = toY(sz.z);
        if (Math.hypot(sx - cx, sy - cy) < cx - 4) {
            radarCtx.fillStyle = '#facc15';
            radarCtx.fillRect(sx - 3, sy - 3, 6, 6);
        }
    }
    for (const cp of state.checkpoints) {
        const cpx = toX(cp.x), cpy = toY(cp.z);
        if (Math.hypot(cpx - cx, cpy - cy) < cx - 4) {
            radarCtx.fillStyle = (cp.openTimer > 0 || cp.brokenTimer > 0) ? '#4ade80' : '#ef4444';
            radarCtx.beginPath(); radarCtx.arc(cpx, cpy, 3, 0, Math.PI * 2); radarCtx.fill();
        }
    }
    const carryingSand = state.player && state.player.vehicle && state.player.vehicle.kind === 'tipper' && !!state.player.vehicle.sandMissionActive && (state.player.vehicle.sandLoad || 0) > 5;
    for (const d of state.sandDropoffs) {
        let dx = toX(d.x) - cx, dy = toY(d.z) - cy;
        const distM = Math.hypot(dx, dy);
        if (carryingSand && distM > cx - 8) {
            dx = (dx / distM) * (cx - 8);
            dy = (dy / distM) * (cx - 8);
        }
        if (carryingSand || distM < cx - 4) {
            radarCtx.save();
            radarCtx.translate(cx + dx, cy + dy);
            radarCtx.rotate(Math.PI / 4);
            radarCtx.fillStyle = d.type === 'BLACK_MARKET' ? '#f97316' : '#06b6d4';
            radarCtx.strokeStyle = '#ffffff';
            radarCtx.lineWidth = 1.2;
            radarCtx.fillRect(-4, -4, 8, 8);
            radarCtx.strokeRect(-4, -4, 8, 8);
            radarCtx.restore();
        }
    }

    for (const off of state.bribeOffices) {
        let ox = toX(off.x) - cx, oy = toY(off.z) - cy;
        const od = Math.hypot(ox, oy);
        const maxR = cx - 9;
        const isEscapeTarget = (state.stars === 3 && off.key === 'babu') || (state.stars >= 4 && off.key === 'neta');
        if (isEscapeTarget && od > maxR) { ox = (ox / od) * maxR; oy = (oy / od) * maxR; }
        if (isEscapeTarget || od < cx - 5) {
            if (isEscapeTarget) {
                radarCtx.save();
                radarCtx.strokeStyle = off.color;
                radarCtx.lineWidth = 1.6;
                radarCtx.setLineDash([4, 3]);
                radarCtx.beginPath();
                radarCtx.moveTo(cx, cy);
                radarCtx.lineTo(cx + ox, cy + oy);
                radarCtx.stroke();
                radarCtx.restore();
            }
            const pulseR = isEscapeTarget ? (5.5 + Math.sin(state.time * 9) * 1.8) : 4.5;
            radarCtx.fillStyle = off.color;
            radarCtx.strokeStyle = '#ffffff';
            radarCtx.lineWidth = isEscapeTarget ? 2.0 : 1.2;
            radarCtx.beginPath();
            radarCtx.arc(cx + ox, cy + oy, pulseR, 0, Math.PI * 2);
            radarCtx.fill();
            radarCtx.stroke();
        }
    }

    const sandMissionActive = !!(state.player && state.player.vehicle && state.player.vehicle.kind === 'tipper' && state.player.vehicle.sandMissionActive);
    if (state.sandDumpyard) {
        const dy = state.sandDumpyard;
        let dx = toX(dy.x) - cx, dz = toY(dy.z) - cy;
        const dDist = Math.hypot(dx, dz);
        const maxR = cx - 9;
        if (carryingSand && dDist > maxR) {
            dx = (dx / dDist) * maxR;
            dz = (dz / dDist) * maxR;
        }
        if (carryingSand || dDist < cx - 5) {
            const blink = sandMissionActive && Math.sin(state.time * 8) > 0;
            const rSize = sandMissionActive
                ? ((carryingSand ? 5.6 : 4.4) + Math.sin(state.time * 8) * 1.4)
                : 4.2;
            radarCtx.fillStyle = blink ? '#facc15' : '#f97316';
            radarCtx.strokeStyle = sandMissionActive ? (blink ? '#ffffff' : '#0f172a') : '#ffffff';
            radarCtx.lineWidth = carryingSand ? 2.0 : (sandMissionActive ? 1.6 : 1.2);
            radarCtx.fillRect(cx + dx - rSize, cy + dz - rSize, rSize * 2, rSize * 2);
            radarCtx.strokeRect(cx + dx - rSize, cy + dz - rSize, rSize * 2, rSize * 2);
        }
    }

    for (const pl of state.kabzaPlots) {
        const kx = toX(pl.x), ky = toY(pl.z);
        if (Math.hypot(kx - cx, ky - cy) < cx - 5) {
            radarCtx.fillStyle = pl.unlocked ? '#22c55e' : '#eab308';
            radarCtx.fillRect(kx - 3.5, ky - 3.5, 7, 7);
        }
    }

    if (state.paperSites) {
        const ps = state.paperSites;
        const pl = state.paperLeak;
        if (pl && pl.route && pl.route.length > 0) {
            radarCtx.save();
            radarCtx.strokeStyle = '#a855f7';
            radarCtx.lineWidth = 2.4;
            radarCtx.beginPath();
            radarCtx.moveTo(cx, cy);
            for (let ri = pl.routeIdx; ri < pl.route.length; ri++) {
                radarCtx.lineTo(toX(pl.route[ri].x), toY(pl.route[ri].z));
            }
            radarCtx.stroke();
            radarCtx.restore();
        }
        const tx = pl && pl.collectorLoc ? pl.collectorLoc.x : ps.pressX;
        const tz = pl && pl.collectorLoc ? pl.collectorLoc.z : ps.pressZ;
        let wx = toX(tx) - cx, wz = toY(tz) - cy;
        const wd = Math.hypot(wx, wz);
        const maxR = cx - 9;
        if (pl && wd > maxR) { wx = (wx / wd) * maxR; wz = (wz / wd) * maxR; }
        if (pl || wd < cx - 5) {
            radarCtx.fillStyle = pl ? '#22c55e' : '#a855f7';
            radarCtx.strokeStyle = '#ffffff';
            radarCtx.lineWidth = 1.5;
            radarCtx.beginPath();
            radarCtx.arc(cx + wx, cy + wz, pl ? (5.5 + Math.sin(state.time * 8) * 1.2) : 4.2, 0, Math.PI * 2);
            radarCtx.fill();
            radarCtx.stroke();
        }
    }

    if (state.customWaypoint) {
        const cw = state.customWaypoint;
        let wx = toX(cw.x) - cx, wz = toY(cw.z) - cy;
        const wd = Math.hypot(wx, wz);
        const maxR = cx - 9;
        if (wd > maxR) { wx = (wx / wd) * maxR; wz = (wz / wd) * maxR; }

        radarCtx.save();
        radarCtx.strokeStyle = 'rgba(236, 72, 153, 0.85)';
        radarCtx.lineWidth = 1.6;
        radarCtx.setLineDash([4, 3]);
        radarCtx.beginPath();
        radarCtx.moveTo(cx, cy);
        radarCtx.lineTo(cx + wx, cy + wz);
        radarCtx.stroke();
        radarCtx.restore();

        radarCtx.fillStyle = '#ec4899';
        radarCtx.strokeStyle = '#ffffff';
        radarCtx.lineWidth = 1.6;
        radarCtx.beginPath();
        radarCtx.arc(cx + wx, cy + wz, 5.2 + Math.sin(state.time * 8) * 1.1, 0, Math.PI * 2);
        radarCtx.fill();
        radarCtx.stroke();
    }

    if (state.mission) {
        let mx = toX(state.mission.tx) - cx;
        let my = toY(state.mission.tz) - cy;
        const md = Math.hypot(mx, my);
        const maxR = cx - 9;
        if (md > maxR) { mx = (mx / md) * maxR; my = (my / md) * maxR; }
        radarCtx.strokeStyle = '#facc15';
        radarCtx.fillStyle = 'rgba(250, 204, 21, 0.35)';
        radarCtx.lineWidth = 2.2;
        radarCtx.beginPath(); radarCtx.arc(cx + mx, cy + my, 5.5, 0, Math.PI * 2); radarCtx.fill(); radarCtx.stroke();
    }

    radarCtx.save();
    radarCtx.translate(cx, cy);
    const dx = Math.sin(pyaw), dz = Math.cos(pyaw);
    radarCtx.rotate(Math.atan2(dz, dx) + Math.PI / 2);
    radarCtx.fillStyle = '#ffffff';
    radarCtx.strokeStyle = '#0f172a';
    radarCtx.lineWidth = 1.5;
    radarCtx.beginPath();
    radarCtx.moveTo(0, -7);
    radarCtx.lineTo(-4.8, 5.5);
    radarCtx.lineTo(0, 2.5);
    radarCtx.lineTo(4.8, 5.5);
    radarCtx.closePath();
    radarCtx.fill(); radarCtx.stroke();
    radarCtx.restore();
}

export function toggleFullMap(forceState = null) {
    const wantOpen = forceState !== null ? forceState : !state.mapOpen;
    if (wantOpen && state.mode !== 'PLAYING') return;
    if (!wantOpen && !state.mapOpen) return;

    state.mapOpen = wantOpen;
    if (wantOpen) {
        state.mode = 'MAP';
        sfx.setEngine(false, 0, 'cycle');
        for (const k in keys) keys[k] = false;
        if (ui.fullMapOverlay) ui.fullMapOverlay.classList.add('visible');
        renderFullMap();
    } else {
        if (ui.fullMapOverlay) ui.fullMapOverlay.classList.remove('visible');
        if (state.mode === 'MAP') state.mode = 'PLAYING';
    }
}

export function setCustomWaypoint(wx, wz, label = 'Custom GPS Pin') {
    state.customWaypoint = { x: wx, z: wz, label };
    if (state.waypointBeacon) {
        state.waypointBeacon.position.set(wx, 36, wz);
        state.waypointBeacon.visible = true;
    }
    if (state.mapOpen) renderFullMap();
}

export function clearCustomWaypoint() {
    state.customWaypoint = null;
    if (state.waypointBeacon) state.waypointBeacon.visible = false;
    if (state.mapOpen) renderFullMap();
}

export function renderFullMap() {
    if (!fullMapCtx || !ui.fullMapCanvas || !state.player) return;
    const w = ui.fullMapCanvas.width, h = ui.fullMapCanvas.height;
    const mv = state.mapView || { zoom: 1, panX: 20, panZ: 0 };
    const halfSpan = 920 / mv.zoom;
    const minX = mv.panX - halfSpan, maxX = mv.panX + halfSpan;
    const minZ = mv.panZ - halfSpan, maxZ = mv.panZ + halfSpan;
    const toMx = (wx) => ((wx - minX) / (maxX - minX)) * w;
    const toMz = (wz) => ((wz - minZ) / (maxZ - minZ)) * h;

    fullMapCtx.clearRect(0, 0, w, h);
    fullMapCtx.fillStyle = '#0284c7';
    fullMapCtx.fillRect(0, 0, w, h);

    fullMapCtx.fillStyle = '#0f172a';
    fullMapCtx.fillRect(toMx(-292), toMz(-308), toMx(295) - toMx(-292), toMz(308) - toMz(-308));

    fullMapCtx.fillStyle = '#7c2d12';
    fullMapCtx.strokeStyle = '#d97706';
    fullMapCtx.lineWidth = 3;
    fullMapCtx.beginPath();
    for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const r = getWestIslandCoastRadius(a);
        const ix = toMx(WEST_ISLAND_CENTER.x + Math.cos(a) * r);
        const iz = toMz(WEST_ISLAND_CENTER.z + Math.sin(a) * r);
        if (i === 0) fullMapCtx.moveTo(ix, iz); else fullMapCtx.lineTo(ix, iz);
    }
    fullMapCtx.closePath();
    fullMapCtx.fill();
    fullMapCtx.stroke();

    const wRW = (9.2 / (maxX - minX)) * w;
    fullMapCtx.fillStyle = '#475569';
    fullMapCtx.fillRect(toMx(-788), toMz(WEST_BRIDGE_Z) - wRW / 2, toMx(-500) - toMx(-788), wRW);
    fullMapCtx.fillRect(toMx(-620) - wRW / 2, toMz(-100), wRW, toMz(150) - toMz(-100));
    fullMapCtx.fillStyle = '#dc2626';
    fullMapCtx.fillRect(toMx(WEST_BRIDGE_START_X), toMz(WEST_BRIDGE_Z) - wRW * 0.65, toMx(WEST_BRIDGE_END_X) - toMx(WEST_BRIDGE_START_X), wRW * 1.3);
    fullMapCtx.font = 'bold 10px "Segoe UI", sans-serif';
    fullMapCtx.textAlign = 'center';
    fullMapCtx.fillStyle = '#fecaca';
    fullMapCtx.fillText('🌉 PASCHIM BRIDGE', toMx(-390), toMz(WEST_BRIDGE_Z) - 8);

    const sandX = toMx(295), waterX = toMx(322);
    fullMapCtx.fillStyle = '#b45309';
    fullMapCtx.fillRect(sandX, toMz(-308), Math.max(0, waterX - sandX), toMz(308) - toMz(-308));

    fullMapCtx.fillStyle = '#1e3a2f';
    fullMapCtx.strokeStyle = '#d4b483';
    fullMapCtx.lineWidth = 3;
    fullMapCtx.beginPath();
    for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const r = getIslandCoastRadius(a);
        const ix = toMx(ISLAND_CENTER.x + Math.cos(a) * r);
        const iz = toMz(ISLAND_CENTER.z + Math.sin(a) * r);
        if (i === 0) fullMapCtx.moveTo(ix, iz); else fullMapCtx.lineTo(ix, iz);
    }
    fullMapCtx.closePath();
    fullMapCtx.fill();
    fullMapCtx.stroke();

    fullMapCtx.fillStyle = '#334155';
    const rW = (ROAD_HALF * 2 / (maxX - minX)) * w;
    for (const r of ROADS) {
        const rx = toMx(r), rz = toMz(r);
        fullMapCtx.fillRect(toMx(-308), rz - rW / 2, toMx(288.5) - toMx(-308), rW);
        fullMapCtx.fillRect(rx - rW / 2, toMz(-308), rW, toMz(308) - toMz(-308));
    }

    fullMapCtx.fillStyle = '#1e3a2f';
    fullMapCtx.fillRect(toMx(505), toMz(-298), toMx(875) - toMx(505), toMz(-155) - toMz(-298));
    const islRW = (9.6 / (maxX - minX)) * w;
    fullMapCtx.fillStyle = '#475569';
    fullMapCtx.fillRect(toMx(500), toMz(BRIDGE_Z) - islRW / 2, toMx(835) - toMx(500), islRW);
    fullMapCtx.fillRect(toMx(620) - islRW / 2, toMz(-182), islRW, toMz(128) - toMz(-182));
    fullMapCtx.fillRect(toMx(750) - islRW / 2, toMz(-182), islRW, toMz(118) - toMz(-182));
    fullMapCtx.fillStyle = '#334155';
    fullMapCtx.fillRect(toMx(565), toMz(-240), toMx(840) - toMx(565), toMz(-196) - toMz(-240));
    fullMapCtx.fillStyle = '#0f172a';
    fullMapCtx.fillRect(toMx(532), toMz(-279), toMx(848) - toMx(532), toMz(-257) - toMz(-279));
    fullMapCtx.fillRect(toMx(541), toMz(-256), toMx(555) - toMx(541), toMz(-182) - toMz(-256));
    fullMapCtx.font = 'bold 9px "Segoe UI", sans-serif';
    fullMapCtx.fillStyle = '#38bdf8';
    fullMapCtx.textAlign = 'center';
    fullMapCtx.fillText('🛫 INTL AIRPORT', toMx(690), toMz(-284));

    fullMapCtx.fillStyle = '#cbd5e1';
    fullMapCtx.fillRect(toMx(BRIDGE_START_X), toMz(BRIDGE_Z) - islRW * 0.65, toMx(BRIDGE_END_X) - toMx(BRIDGE_START_X), islRW * 1.3);
    fullMapCtx.fillStyle = '#facc15';
    fullMapCtx.fillRect(toMx(BRIDGE_START_X), toMz(BRIDGE_Z) - 1, toMx(BRIDGE_END_X) - toMx(BRIDGE_START_X), 2);
    fullMapCtx.font = 'bold 10px "Segoe UI", sans-serif';
    fullMapCtx.textAlign = 'center';
    fullMapCtx.fillStyle = '#fef08a';
    fullMapCtx.fillText('🌉 DWEEP BRIDGE', toMx(390), toMz(BRIDGE_Z) - 8);

    for (const g of state.garages) {
        const gx = toMx(g.x), gz = toMz(g.z);
        fullMapCtx.fillStyle = '#16a34a';
        fullMapCtx.beginPath(); fullMapCtx.arc(gx, gz, 5, 0, Math.PI * 2); fullMapCtx.fill();
    }

    fullMapCtx.font = 'bold 10px "Segoe UI", sans-serif';
    fullMapCtx.textAlign = 'center';
    for (const lm of state.landmarks) {
        const lx = toMx(lm.x), lz = toMz(lm.z);
        fullMapCtx.fillStyle = lm.color || '#facc15';
        fullMapCtx.beginPath(); fullMapCtx.arc(lx, lz, 5.5, 0, Math.PI * 2); fullMapCtx.fill();
        fullMapCtx.fillStyle = '#cbd5e1';
        fullMapCtx.fillText(lm.icon || '', lx, lz - 8);
    }

    for (const sz of state.sandZones) {
        const sx = toMx(sz.x), szY = toMz(sz.z);
        fullMapCtx.fillStyle = '#f97316';
        fullMapCtx.fillRect(sx - 4, szY - 4, 8, 8);
    }
    if (state.sandDumpyard) {
        const dy = state.sandDumpyard;
        const dx = toMx(dy.x), dz = toMz(dy.z);
        const blink = Math.sin(state.time * 7) > 0;
        const half = 6.5 + Math.sin(state.time * 7) * 1.8;
        fullMapCtx.fillStyle = blink ? '#facc15' : '#f97316';
        fullMapCtx.strokeStyle = '#ffffff';
        fullMapCtx.lineWidth = 2.0;
        fullMapCtx.fillRect(dx - half, dz - half, half * 2, half * 2);
        fullMapCtx.strokeRect(dx - half, dz - half, half * 2, half * 2);
        fullMapCtx.fillStyle = '#fef08a';
        fullMapCtx.fillText('Sand Storage Dumpyard', dx, dz - 12);
    }

    for (const pl of state.kabzaPlots) {
        const kx = toMx(pl.x), kz = toMz(pl.z);
        fullMapCtx.fillStyle = pl.unlocked ? '#22c55e' : '#eab308';
        fullMapCtx.fillRect(kx - 5, kz - 5, 10, 10);
        fullMapCtx.fillStyle = '#fde047';
        fullMapCtx.fillText(pl.unlocked ? 'Owned' : 'Kabza', kx, kz - 8);
    }

    for (const off of state.bribeOffices) {
        const ox = toMx(off.x), oz = toMz(off.z);
        fullMapCtx.fillStyle = off.color;
        fullMapCtx.strokeStyle = '#ffffff';
        fullMapCtx.lineWidth = 1.8;
        fullMapCtx.beginPath(); fullMapCtx.arc(ox, oz, 7.5, 0, Math.PI * 2); fullMapCtx.fill(); fullMapCtx.stroke();
        fullMapCtx.fillStyle = '#ffffff';
        fullMapCtx.fillText(off.key === 'neta' ? 'Neta HQ' : 'Babu Office', ox, oz - 11);
    }

    if (state.paperSites) {
        const ps = state.paperSites;
        const pl = state.paperLeak;
        const px1 = toMx(ps.pressX), pz1 = toMz(ps.pressZ);
        fullMapCtx.fillStyle = '#a855f7';
        fullMapCtx.beginPath(); fullMapCtx.arc(px1, pz1, 6.5, 0, Math.PI * 2); fullMapCtx.fill();
        fullMapCtx.fillStyle = '#e9d5ff';
        fullMapCtx.fillText('Exam Press', px1, pz1 - 9);

        if (pl && pl.route && pl.route.length > 0) {
            fullMapCtx.save();
            fullMapCtx.strokeStyle = '#a855f7';
            fullMapCtx.lineWidth = 3.0;
            fullMapCtx.beginPath();
            for (let ri = pl.routeIdx; ri < pl.route.length; ri++) {
                const rx = toMx(pl.route[ri].x), rz = toMz(pl.route[ri].z);
                if (ri === pl.routeIdx) fullMapCtx.moveTo(rx, rz);
                else fullMapCtx.lineTo(rx, rz);
            }
            fullMapCtx.stroke();
            fullMapCtx.restore();
        }
        if (pl && pl.collectorLoc) {
            const cx1 = toMx(pl.collectorLoc.x), cz1 = toMz(pl.collectorLoc.z);
            fullMapCtx.fillStyle = '#22c55e';
            fullMapCtx.strokeStyle = '#ffffff';
            fullMapCtx.lineWidth = 2.0;
            fullMapCtx.beginPath(); fullMapCtx.arc(cx1, cz1, 8, 0, Math.PI * 2); fullMapCtx.fill(); fullMapCtx.stroke();
            fullMapCtx.fillStyle = '#86efac';
            fullMapCtx.fillText('Paper Collector', cx1, cz1 - 11);
        }
    }

    if (state.mission) {
        const mx = toMx(state.mission.tx), mz = toMz(state.mission.tz);
        fullMapCtx.strokeStyle = '#facc15';
        fullMapCtx.fillStyle = 'rgba(250, 204, 21, 0.35)';
        fullMapCtx.lineWidth = 2.4;
        fullMapCtx.beginPath(); fullMapCtx.arc(mx, mz, 9, 0, Math.PI * 2); fullMapCtx.fill(); fullMapCtx.stroke();
    }

    const p = state.player;
    const pwx = p.vehicle ? p.vehicle.x : p.x;
    const pwz = p.vehicle ? p.vehicle.z : p.z;
    const pyaw = p.vehicle ? p.vehicle.yaw : p.yaw;
    const pmx = toMx(pwx), pmz = toMz(pwz);

    if (state.customWaypoint) {
        const cw = state.customWaypoint;
        const cx1 = toMx(cw.x), cz1 = toMz(cw.z);
        fullMapCtx.save();
        fullMapCtx.strokeStyle = '#ec4899';
        fullMapCtx.lineWidth = 2.6;
        fullMapCtx.setLineDash([8, 6]);
        fullMapCtx.beginPath();
        fullMapCtx.moveTo(pmx, pmz);
        fullMapCtx.lineTo(cx1, cz1);
        fullMapCtx.stroke();
        fullMapCtx.restore();

        fullMapCtx.fillStyle = '#ec4899';
        fullMapCtx.strokeStyle = '#ffffff';
        fullMapCtx.lineWidth = 2;
        fullMapCtx.beginPath(); fullMapCtx.arc(cx1, cz1, 8, 0, Math.PI * 2); fullMapCtx.fill(); fullMapCtx.stroke();
        fullMapCtx.fillStyle = '#fbcfe8';
        fullMapCtx.fillText(cw.label, cx1, cz1 - 12);

        if (ui.fullMapStatus) {
            const distM = Math.round(dist2D(pwx, pwz, cw.x, cw.z));
            ui.fullMapStatus.textContent = `📍 Waypoint: ${cw.label} (${distM}m away) — Click elsewhere to move or Clear`;
        }
    } else if (ui.fullMapStatus) {
        ui.fullMapStatus.textContent = 'Click or tap anywhere on the map to set a GPS waypoint';
    }

    fullMapCtx.save();
    fullMapCtx.translate(pmx, pmz);
    fullMapCtx.rotate(Math.atan2(Math.cos(pyaw), Math.sin(pyaw)) + Math.PI / 2);
    fullMapCtx.fillStyle = '#ffffff';
    fullMapCtx.strokeStyle = '#0f172a';
    fullMapCtx.lineWidth = 2;
    fullMapCtx.beginPath();
    fullMapCtx.moveTo(0, -10);
    fullMapCtx.lineTo(-6.5, 7);
    fullMapCtx.lineTo(0, 3);
    fullMapCtx.lineTo(6.5, 7);
    fullMapCtx.closePath();
    fullMapCtx.fill();
    fullMapCtx.stroke();
    fullMapCtx.restore();
}

export function initMapListeners() {
    if (ui.radarWrap) {
        ui.radarWrap.addEventListener('click', () => {
            toggleFullMap();
        });
    }
    if (ui.closeMapBtn) {
        ui.closeMapBtn.addEventListener('click', () => {
            toggleFullMap(false);
        });
    }
    if (ui.clearWaypointBtn) {
        ui.clearWaypointBtn.addEventListener('click', () => {
            clearCustomWaypoint();
        });
    }
    if (ui.fullMapOverlay) {
        ui.fullMapOverlay.addEventListener('click', (e) => {
            if (e.target === ui.fullMapOverlay) toggleFullMap(false);
        });
    }
    if (ui.fullMapCanvas) {
        const adjustMapZoom = (factor) => {
            if (!state.mapView) state.mapView = { zoom: 1, panX: 20, panZ: 0 };
            state.mapView.zoom = clamp(state.mapView.zoom * factor, 1.0, 5.0);
            if (state.mapView.zoom <= 1.01) { state.mapView.panX = 20; state.mapView.panZ = 0; }
            renderFullMap();
        };
        const zIn = document.getElementById('mapZoomInBtn');
        const zOut = document.getElementById('mapZoomOutBtn');
        const zRst = document.getElementById('mapZoomResetBtn');
        if (zIn) zIn.addEventListener('click', () => adjustMapZoom(1.35));
        if (zOut) zOut.addEventListener('click', () => adjustMapZoom(1 / 1.35));
        if (zRst) zRst.addEventListener('click', () => {
            state.mapView = { zoom: 1, panX: 20, panZ: 0 };
            renderFullMap();
        });
        ui.fullMapCanvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            adjustMapZoom(e.deltaY < 0 ? 1.18 : 1 / 1.18);
        }, { passive: false });

        let mapDrag = { active: false, moved: false, sx: 0, sy: 0, px: 20, pz: 0 };
        ui.fullMapCanvas.addEventListener('mousedown', (e) => {
            if (!state.mapView) state.mapView = { zoom: 1, panX: 20, panZ: 0 };
            mapDrag = { active: true, moved: false, sx: e.clientX, sy: e.clientY, px: state.mapView.panX, pz: state.mapView.panZ };
        });
        window.addEventListener('mousemove', (e) => {
            if (!mapDrag.active || !state.mapOpen) return;
            const dx = e.clientX - mapDrag.sx, dy = e.clientY - mapDrag.sy;
            if (Math.hypot(dx, dy) > 4) mapDrag.moved = true;
            if (mapDrag.moved && ui.fullMapCanvas) {
                const rect = ui.fullMapCanvas.getBoundingClientRect();
                const span = (920 * 2) / state.mapView.zoom;
                state.mapView.panX = clamp(mapDrag.px - (dx / rect.width) * span, -750, 780);
                state.mapView.panZ = clamp(mapDrag.pz - (dy / rect.height) * span, -280, 280);
                renderFullMap();
            }
        });
        window.addEventListener('mouseup', () => { mapDrag.active = false; });

        ui.fullMapCanvas.addEventListener('click', (e) => {
            if (mapDrag.moved) { mapDrag.moved = false; return; }
            const rect = ui.fullMapCanvas.getBoundingClientRect();
            const nx = (e.clientX - rect.left) / rect.width;
            const ny = (e.clientY - rect.top) / rect.height;
            const mv = state.mapView || { zoom: 1, panX: 20, panZ: 0 };
            const halfSpan = 920 / mv.zoom;
            const minX = mv.panX - halfSpan, maxX = mv.panX + halfSpan;
            const minZ = mv.panZ - halfSpan, maxZ = mv.panZ + halfSpan;
            let wx = clamp(minX + nx * (maxX - minX), WORLD_WEST + 8, WORLD_EAST - 8);
            let wz = clamp(minZ + ny * (maxZ - minZ), -WORLD_HALF + 8, WORLD_HALF - 8);

            if (state.customWaypoint && dist2D(wx, wz, state.customWaypoint.x, state.customWaypoint.z) < 16) {
                clearCustomWaypoint();
                return;
            }

            let label = 'Custom GPS Pin';
            const pois = [
                ...state.landmarks.map(l => ({ x: l.x, z: l.z, label: l.label })),
                ...state.bribeOffices.map(o => ({ x: o.x, z: o.z, label: o.name })),
                ...state.kabzaPlots.map(k => ({ x: k.x, z: k.z, label: k.name })),
                ...(state.sandDumpyard ? [{ x: state.sandDumpyard.x, z: state.sandDumpyard.z, label: 'Sand Dumpyard' }] : []),
                ...(state.paperSites ? [
                    { x: state.paperSites.pressX, z: state.paperSites.pressZ, label: 'Exam Printing Press' },
                    { x: state.paperSites.mainX, z: state.paperSites.mainZ, label: 'Coaching Centre' }
                ] : [])
            ];
            let bestD = 20;
            for (const poi of pois) {
                const pd = dist2D(wx, wz, poi.x, poi.z);
                if (pd < bestD) { bestD = pd; wx = poi.x; wz = poi.z; label = poi.label; }
            }
            setCustomWaypoint(wx, wz, label);
        });
    }
}

