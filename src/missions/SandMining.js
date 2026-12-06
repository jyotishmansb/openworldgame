import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { DUMPYARD_POS, WORLD_HALF, WORLD_EAST } from '../config/constants.js';
import { clamp, lerp, dist2D, rand, pick } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, setNews, spawnComicPopup } from '../ui/Notifications.js';
import { makeSignSprite } from '../utils/Textures.js';
import { spawnBurst } from '../systems/Pools.js';
import { getRiverTerrainHeight } from '../systems/Terrain.js';
import { spawnVehicle } from '../entities/VehicleManager.js';
import { spawnNpc } from '../npc/NPCManager.js';
import { addHeat, canStartMission } from '../police/WantedSystem.js';
import { engine, state } from '../core/State.js';

export const MIN_SAND_DELIVERY = 40; // Configurable minimum % required for delivery

export function spawnSandHazard(x, z) {
    const { scene } = engine;
    const hy = getRiverTerrainHeight(x, z);
    const mesh = new THREE.Mesh(
        new THREE.ConeGeometry(2.8, 1.35, 10),
        new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.95 })
    );
    mesh.position.set(x, hy + 0.62, z);
    mesh.castShadow = true;
    scene.add(mesh);
    state.sandHazards.push({ mesh, x, z, r: 3.4, life: 22.0 });
}

export function triggerHydraulicSandDump() {
    if (state.mode !== 'PLAYING') return;
    const p = state.player;
    if (!p || !p.vehicle || p.vehicle.kind !== 'tipper') return;
    const v = p.vehicle;
    if ((v.sandLoad || 0) < 15) {
        showToast('Need at least 15% Sand Cargo to Hydraulic Dump!', '#f87171');
        return;
    }
    if (v.bedTiltTimer > 0.2) return;

    v.sandLoad = Math.max(0, v.sandLoad - 35);
    v.bedTiltTimer = 1.45;
    const dropX = v.x - Math.sin(v.yaw) * 4.8;
    const dropZ = v.z - Math.cos(v.yaw) * 4.8;
    spawnSandHazard(dropX, dropZ);
    spawnBurst(dropX, getRiverTerrainHeight(dropX, dropZ) + 1.0, dropZ, '#eab308', 18, 9, 0.75);
    sfx.crash(false);
    spawnComicPopup(dropX, getRiverTerrainHeight(dropX, dropZ) + 2.8, dropZ, '⏳ SAND TRAP! -35% CARGO', '#facc15');
    showToast('⏳ Hydraulic Sand Dump! Pursuers will spin out!', '#facc15');
}

export function spillSandCargo(v, amount, showMsg = true) {
    if (!v || v.kind !== 'tipper' || (v.sandLoad || 0) <= 0) return;
    const lost = Math.min(v.sandLoad, amount);
    v.sandLoad = Math.max(0, v.sandLoad - lost);
    v.sandSpilled = true;
    const sx = v.x - Math.sin(v.yaw) * 3.2;
    const sz = v.z - Math.cos(v.yaw) * 3.2;
    spawnBurst(sx, v.y + 1.4, sz, '#eab308', 6, 5.5, 0.45);
    if (showMsg && lost >= 3) {
        spawnComicPopup(v.x, v.y + 3.2, v.z, `⏳ -${Math.round(lost)}% SAND SPILLED!`, '#fb923c');
    }
}

function failSandMission(v, reason) {
    const { scene } = engine;
    if (v) {
        v.sandLoad = 0;
        v.sandMissionActive = false;
        v.sandLoadingStarted = false;
        v.hadSandRun = false;
        v.sandSpilled = false;
        v.sandWarnStage = 0;
        v.dumpyardUnload = null;
    }
    sfx.wasted();
    for (let i = state.vehicles.length - 1; i >= 0; i--) {
        if (state.vehicles[i].isSandRival) {
            scene.remove(state.vehicles[i].root);
            state.vehicles.splice(i, 1);
        }
    }
    if (ui.sandHud) ui.sandHud.classList.remove('visible');
    showToast(`❌ ${reason}`, '#ef4444');
    setNews('SAND MAFIA WINS: Rival blockade spilled the stolen sand before reaching storage!');
    if (ui.kabzaResultModal) {
        ui.kabzaResultTitle.textContent = '🏜️ SAND WASTED!';
        ui.kabzaResultTitle.style.color = '#ef4444';
        ui.kabzaResultDesc.textContent = `${reason} (Minimum required: ${MIN_SAND_DELIVERY}%)`;
        state.lastFailedMission = 'SAND_THEFT';
        state.lastSandTipper = v || null;
        if (ui.kabzaRetryBtn) ui.kabzaRetryBtn.style.display = 'none';
        ui.kabzaResultModal.classList.add('visible');
    }
}

export function tryStartSandMining() {
    if (state.mode !== 'PLAYING' || !state.player) return false;
    const p = state.player;
    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;
    let nearSz = null;
    for (const sz of state.sandZones) {
        if (dist2D(px, pz, sz.x, sz.z) < sz.r + 6) {
            nearSz = sz;
            break;
        }
    }
    if (!nearSz) return false;

    if (!canStartMission(true)) return true;

    const v = p.vehicle;
    if (!v || v.kind !== 'tipper') {
        showToast('🚚 Bring a Sand Tipper truck near the beach JCB and press [E]!', '#facc15');
        return true;
    }
    if (v.sandLoad >= 100) {
        if (!v.sandMissionActive) {
            v.sandMissionActive = true;
            v.hadSandRun = true;
            v.sandSpilled = false;
            v.sandWarnStage = 0;
            sfx.tenderWin();
            showToast('🚚 SAND MINING STARTED! Deliver sand to Sand Storage Dumpyard!', '#4ade80');
        } else {
            showToast('🚚 Tipper is already 100% loaded! Drive to Sand Storage Dumpyard!', '#4ade80');
        }
        return true;
    }
    if (!v.sandLoadingStarted) {
        v.sandMissionActive = true;
        v.sandLoadingStarted = true;
        v.sandSpilled = false;
        v.hadSandRun = false;
        v.sandWarnStage = 0;
        sfx.tenderWin();
        showToast('⛏️ SAND MINING STARTED! Stay under the JCB to load sand!', '#facc15');
    }
    return true;
}

export function restartSandMission() {
    if (!canStartMission(true)) return;
    const p = state.player;
    const tv = (p && p.vehicle && p.vehicle.kind === 'tipper') ? p.vehicle : state.lastSandTipper;
    if (tv) {
        tv.x = 302; tv.z = -142; tv.y = 0.5;
        tv.vx = 0; tv.vy = 0; tv.vz = 0;
        tv.yaw = Math.PI / 2;
        tv.rollAngle = 0; tv.rollVel = 0; tv.rolledOver = false;
        tv.sandLoad = 0;
        tv.sandMissionActive = false;
        tv.sandLoadingStarted = false;
        tv.hadSandRun = false;
        tv.sandWarnStage = 0;
        tv.hp = tv.maxHp;
        if (p && p.vehicle === tv) {
            p.x = tv.x; p.z = tv.z; p.y = tv.y;
        }
    }
    showToast('🚚 Returned to River Sand Ghat! Load up to 100% and protect at least 40%!', '#facc15');
}

export function buildSandDumpyard(city) {
    const { mats } = engine;
    const dx = DUMPYARD_POS.x, dz = DUMPYARD_POS.z;
    const grp = new THREE.Group();
    grp.position.set(dx, 0, dz);

    const wallMat = new THREE.MeshLambertMaterial({ color: '#475569' });
    const yardFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(26, 26),
        new THREE.MeshLambertMaterial({ color: '#785a3c' })
    );
    yardFloor.rotation.x = -Math.PI / 2;
    yardFloor.position.y = 0.04;
    grp.add(yardFloor);

    const wNorth = new THREE.Mesh(new THREE.BoxGeometry(26, 2.8, 0.6), wallMat);
    wNorth.position.set(0, 1.4, -13);
    const wSouth = wNorth.clone(); wSouth.position.z = 13;
    const wWest = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.8, 26), wallMat);
    wWest.position.set(-13, 1.4, 0);
    const wEastN = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.8, 7), wallMat);
    wEastN.position.set(13, 1.4, -9.5);
    const wEastS = wEastN.clone(); wEastS.position.z = 9.5;
    grp.add(wNorth, wSouth, wWest, wEastN, wEastS);

    const booth = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, 3.2), mats.concrete);
    booth.position.set(10.5, 1.3, -7.2);
    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 3.6), mats.hazard);
    boothRoof.position.set(10.5, 2.7, -7.2);
    grp.add(booth, boothRoof);

    const stockpile = new THREE.Mesh(
        new THREE.ConeGeometry(5.8, 4.2, 12),
        new THREE.MeshLambertMaterial({ color: '#eab308' })
    );
    stockpile.position.set(-5.8, 2.1, -5.2);
    grp.add(stockpile);

    const bayRing = new THREE.Mesh(
        new THREE.RingGeometry(5.0, 6.4, 24),
        new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );
    bayRing.rotation.x = -Math.PI / 2;
    bayRing.position.set(1.5, 0.14, 3.5);

    const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 2.2, 68, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })
    );
    beacon.position.set(1.5, 34, 3.5);
    beacon.visible = false;

    const sign = makeSignSprite('🏗️ SAND STORAGE DUMPYARD (UNLOAD)', '#b45309', '#fef08a');
    sign.position.set(0, 7.2, 0);

    grp.add(bayRing, beacon, sign);
    city.add(grp);

    state.buildings.push({ x: dx, z: dz - 13, hw: 13.2, hd: 0.6 });
    state.buildings.push({ x: dx, z: dz + 13, hw: 13.2, hd: 0.6 });
    state.buildings.push({ x: dx - 13, z: dz, hw: 0.6, hd: 13.2 });

    state.sandDumpyard = {
        x: dx + 1.5,
        z: dz + 3.5,
        yardX: dx,
        yardZ: dz,
        r: 8.8,
        stockpile,
        stockScale: 1.0,
        beacon,
        bayRing
    };
}

export function updateSandMining(dt) {
    const { scene } = engine;
    const p = state.player;
    if (!p) return;

    if (state.riverWaterMat) {
        state.riverWaterMat.uniforms.uTime.value = state.time;
    }
    if (state.westWaterMat) {
        state.westWaterMat.uniforms.uTime.value = state.time;
    }
    for (const fp of state.floatingRiverProps) {
        fp.mesh.position.y = fp.baseY + Math.sin(state.time * 2.1 + fp.phase) * 0.07;
        fp.mesh.rotation.z = Math.sin(state.time * 1.7 + fp.phase) * 0.045;
        fp.mesh.rotation.x = Math.cos(state.time * 1.4 + fp.phase) * 0.03;
    }

    const v = p.vehicle;
    const isTipper = v && v.kind === 'tipper';
    const sandRun = isTipper && !!v.sandMissionActive && (v.sandLoad || 0) > 0;
    let pillMsg = '';

    if (sandRun) {
        state.stars = 0;
        state.heat = 0;
        state.bustedMeter = 0;
    }
    if (ui.copsPaidPill) ui.copsPaidPill.classList.toggle('visible', sandRun);

    for (const tv of state.vehicles) {
        if (tv.kind !== 'tipper') continue;
        const frac = clamp((tv.sandLoad || 0) / 100, 0, 1);
        if (tv.sandMound) {
            tv.sandMound.visible = frac > 0.01;
            tv.sandMound.scale.set(0.96, 0.15 + frac * 1.05, 1.55);
            tv.sandMound.position.y = 0.22 + frac * 0.35;
        }
        if (tv.bedTiltTimer > 0) tv.bedTiltTimer = Math.max(0, tv.bedTiltTimer - dt);
        const targetTilt = tv.bedTiltTimer > 0 ? 0.56 : 0;
        tv.bedTilt = lerp(tv.bedTilt || 0, targetTilt, dt * 6.5);
        if (tv.dumpBed) tv.dumpBed.rotation.x = -tv.bedTilt;
        if (tv.pistonMesh) {
            tv.pistonMesh.scale.y = 1 + tv.bedTilt * 1.4;
            tv.pistonMesh.position.y = 1.25 + tv.bedTilt * 0.85;
        }
    }

    for (const sz of state.sandZones) {
        const inZoneSlow = isTipper && dist2D(v.x, v.z, sz.x, sz.z) < sz.r && Math.hypot(v.vx, v.vz) < 5.5 && v.sandLoad < 100;
        const isPlayerLoading = inZoneSlow && !!v.sandLoadingStarted && state.stars === 0;
        sz.active = isPlayerLoading;
        if (isPlayerLoading) {
            sz.scoopPhase += dt * 3.8;
            const prevLoad = v.sandLoad;
            v.sandLoad = Math.min(100, v.sandLoad + dt * 22);
            if (Math.random() < dt * 10) {
                spawnBurst(v.x - Math.sin(v.yaw) * 1.2, v.y + 2.6, v.z - Math.cos(v.yaw) * 1.2, '#eab308', 4, 4.5, 0.45);
            }
            pillMsg = `⛏️ JCB LOADING SAND: ${Math.round(v.sandLoad)}%`;
            if (prevLoad <= 1) { v.sandSpilled = false; v.hadSandRun = false; v.sandWarnStage = 0; }
            if (v.sandLoad >= 100) {
                v.hadSandRun = true;
                v.sandLoadingStarted = false;
            }
            if (prevLoad < 100 && v.sandLoad >= 100) {
                sfx.tenderWin();
                showToast('🚚 TIPPER 100% LOADED! Deliver to Sand Storage Dumpyard or Buyers!', '#4ade80');
                setNews('SAND MAFIA ALERT: Overloaded 6-wheeler tipper spotted leaving River Ghat!');
            }
        } else {
            sz.scoopPhase += dt * 0.9;
            const px = v ? v.x : p.x;
            const pz = v ? v.z : p.z;
            if (!pillMsg && dist2D(px, pz, sz.x, sz.z) < sz.r + 6) {
                if (state.stars > 0) {
                    pillMsg = `🔒 SAND MINING LOCKED — Lose Wanted (${'★'.repeat(state.stars)})`;
                } else if (isTipper && v.sandLoad < 100) {
                    pillMsg = '⛏️ [E] START SAND MINING — Load Sand at Beach JCB!';
                } else {
                    pillMsg = '⛏️ Find a truck & press [E] near beach JCB to load sand!';
                }
            }
        }
        if (sz.boomGroup && sz.armGroup) {
            const s = Math.sin(sz.scoopPhase);
            sz.boomGroup.rotation.x = isPlayerLoading ? (-0.15 + s * 0.25) : (-0.05 + s * 0.06);
            sz.armGroup.rotation.x = isPlayerLoading ? (0.1 + Math.cos(sz.scoopPhase) * 0.35) : (s * 0.08);
        }
    }

    for (const cp of state.checkpoints) {
        if (cp.openTimer > 0) cp.openTimer = Math.max(0, cp.openTimer - dt);
        if (cp.brokenTimer > 0) cp.brokenTimer = Math.max(0, cp.brokenTimer - dt);

        const isOpen = cp.openTimer > 0 || cp.brokenTimer > 0;
        const targetArmRot = cp.brokenTimer > 0 ? 1.45 : (cp.openTimer > 0 ? -1.32 : 0);
        cp.armPivot.rotation.x = lerp(cp.armPivot.rotation.x, targetArmRot, dt * 8);

        if (sandRun && v.sandLoad > 5) {
            const dCp = dist2D(v.x, v.z, cp.x, cp.z);
            if (dCp < 18 && !isOpen && !pillMsg) {
                pillMsg = '☠️ MAFIA AMBUSH GATE: RAM AT SPEED OR BRIBE [Space/B]!';
            }
            if (!isOpen && Math.abs(v.x - cp.x) < 2.2 && Math.abs(v.z - cp.z) < 4.5) {
                const spd = Math.hypot(v.vx, v.vz);
                if (spd > 8.5) {
                    cp.brokenTimer = 25.0;
                    sfx.crash(true);
                    state.shake = Math.max(state.shake, 0.55);
                    spawnBurst(cp.x, 1.4, cp.z, '#f59e0b', 16, 12, 0.55);
                    spawnComicPopup(cp.x, 3.2, cp.z, '💥 AMBUSH GATE SMASHED!', '#ef4444');
                    const rv1 = spawnVehicle('bike', cp.x - 16, cp.z + 12, Math.atan2(v.x - cp.x, v.z - cp.z), true, '#111827');
                    rv1.isSandRival = true;
                    const rv2 = spawnVehicle('suv', cp.x - 24, cp.z - 14, Math.atan2(v.x - cp.x, v.z - cp.z), true, '#111827');
                    rv2.isSandRival = true;
                    showToast('⚠️ Mafia Ambush Squad deployed! Shoot or ram them!', '#f87171');
                } else {
                    v.vx *= 0.25; v.vz *= 0.25;
                    v.x = cp.x + (v.x >= cp.x ? 2.4 : -2.4);
                }
            }
        }
    }

    for (let i = state.sandHazards.length - 1; i >= 0; i--) {
        const h = state.sandHazards[i];
        h.life -= dt;
        if (h.life <= 0) {
            scene.remove(h.mesh);
            state.sandHazards.splice(i, 1);
            continue;
        }
        for (const ov of state.vehicles) {
            if (ov === p.vehicle || ov.stunTimer > 0) continue;
            if ((ov.isPolicePatrol || ov.isSandRival) && dist2D(ov.x, ov.z, h.x, h.z) < h.r + ov.spec.radius * 0.6) {
                if (ov.isSandRival && ov.kind === 'bike') {
                    ov.hp = 0;
                    if (v) v.mafiasEliminated = (v.mafiasEliminated || 0) + 1;
                    spawnBurst(ov.x, 1.2, ov.z, '#f97316', 18, 12, 0.6);
                    sfx.explosion();
                    spawnComicPopup(ov.x, 2.8, ov.z, '💥 BIKE WIPED OUT IN SAND!', '#facc15');
                    scene.remove(ov.root);
                    const vIdx = state.vehicles.indexOf(ov);
                    if (vIdx !== -1) state.vehicles.splice(vIdx, 1);
                } else {
                    ov.stunTimer = 3.5;
                    ov.hp = Math.max(10, ov.hp - 45);
                    ov.yaw += 2.1;
                    ov.vx *= 0.12;
                    ov.vz *= 0.12;
                    sfx.crash(false);
                    spawnBurst(h.x, 1.0, h.z, '#eab308', 14, 10, 0.55);
                    spawnComicPopup(ov.x, 2.8, ov.z, '⏳ SPUN OUT IN SAND!', '#facc15');
                }
                scene.remove(h.mesh);
                state.sandHazards.splice(i, 1);
                break;
            }
        }
    }

    if (sandRun && v.x < 292 && !v.dumpyardUnload) {
        state.mafiaWaveCd = Math.max(0, (state.mafiaWaveCd || 0) - dt);
        const activeRivals = state.vehicles.filter(rv => rv.isSandRival).length;
        if (state.mafiaWaveCd <= 0 && activeRivals < 4 && dist2D(v.x, v.z, DUMPYARD_POS.x, DUMPYARD_POS.z) > 45) {
            state.mafiaWaveCd = 9.5;
            const waveCount = activeRivals === 0 ? 2 : 1;
            for (let wi = 0; wi < waveCount; wi++) {
                const isBlocker = wi === 0;
                const rKind = isBlocker ? 'suv' : 'bike';
                const dirX = Math.hypot(v.vx, v.vz) > 2 ? v.vx / Math.hypot(v.vx, v.vz) : -1;
                const dirZ = Math.hypot(v.vx, v.vz) > 2 ? v.vz / Math.hypot(v.vx, v.vz) : 0;
                const sx = isBlocker
                    ? clamp(v.x + dirX * 42 + rand(-6, 6), -WORLD_HALF + 16, WORLD_EAST - 16)
                    : clamp(v.x - 28 + rand(-14, 14), -WORLD_HALF + 16, WORLD_EAST - 16);
                const sz = isBlocker
                    ? clamp(v.z + dirZ * 42 + rand(-5, 5), -WORLD_HALF + 16, WORLD_HALF - 16)
                    : clamp(v.z + pick([-34, 34]) + rand(-8, 8), -WORLD_HALF + 16, WORLD_HALF - 16);
                const rv = spawnVehicle(rKind, sx, sz, Math.atan2(v.x - sx, v.z - sz), true, '#111827');
                rv.isSandRival = true;
                rv.isSandBlocker = isBlocker;
                rv.hp = rKind === 'bike' ? 55 : 115;
                rv.maxHp = rv.hp;
            }
            showToast('⚠️ Rival Mafia blocking the road ahead! Evade them & protect your sand!', '#f87171');
        }
    }

    // Mark active delivery once tipper leaves loading ghat with >= MIN_SAND_DELIVERY
    if (sandRun && v.sandLoad >= MIN_SAND_DELIVERY && v.x < 294) {
        v.hadSandRun = true;
    }

    // Sand Cargo HUD & warning thresholds (80% minor, 60% serious, < MIN_SAND_DELIVERY fail)
    if (ui.sandHud) {
        if (sandRun || (isTipper && v.dumpyardUnload)) {
            const pct = Math.round(v.sandLoad);
            ui.sandHud.classList.add('visible');
            ui.sandHudLbl.textContent = `SAND LOAD: ${pct}%`;
            ui.sandHudFill.style.width = `${pct}%`;
            if (pct < MIN_SAND_DELIVERY) {
                ui.sandHudWarn.textContent = `CRITICAL! (< ${MIN_SAND_DELIVERY}%)`;
                ui.sandHudWarn.style.color = '#ef4444';
                ui.sandHudFill.style.background = '#ef4444';
            } else if (pct <= 60) {
                ui.sandHudWarn.textContent = 'SERIOUS SPILL!';
                ui.sandHudWarn.style.color = '#f97316';
                ui.sandHudFill.style.background = '#f97316';
            } else if (pct <= 80) {
                ui.sandHudWarn.textContent = 'MINOR WARNING';
                ui.sandHudWarn.style.color = '#facc15';
                ui.sandHudFill.style.background = '#facc15';
                if ((v.sandWarnStage || 0) < 1) {
                    v.sandWarnStage = 1;
                    showToast('⚠️ Minor Sand Spill (80% left)! Evade mafia & protect cargo!', '#facc15');
                }
            } else {
                ui.sandHudWarn.textContent = `SAFE (Min ${MIN_SAND_DELIVERY}%)`;
                ui.sandHudWarn.style.color = '#4ade80';
                ui.sandHudFill.style.background = 'linear-gradient(90deg, #eab308, #4ade80)';
            }
        } else {
            ui.sandHud.classList.remove('visible');
        }
    }

    // Fail Sand Theft immediately if cargo falls below MIN_SAND_DELIVERY (70%) during delivery
    if (sandRun && v.hadSandRun && !v.dumpyardUnload && v.sandLoad < MIN_SAND_DELIVERY) {
        failSandMission(v, 'SAND WASTED! Not enough sand left for delivery!');
        return;
    }

    const activeMafiaCount = state.vehicles.filter(rv => rv.isSandRival).length
        + state.npcs.filter(n => n.isSandMafia && n.state !== 'DOWN' && n.hp > 0).length;
    if (ui.mafiaCounterPill) {
        if (sandRun || activeMafiaCount > 0) {
            ui.mafiaCounterPill.textContent = `🔫 Mafia Pursuers Remaining: ${activeMafiaCount}`;
            ui.mafiaCounterPill.classList.add('visible');
        } else {
            ui.mafiaCounterPill.classList.remove('visible');
        }
    }

    if (sandRun && v.sandLoad > 5) {
        for (const d of state.sandDropoffs) {
            const distD = dist2D(v.x, v.z, d.x, d.z);
            if (distD < d.r) {
                if (Math.hypot(v.vx, v.vz) < 7.0) {
                    const frac = v.sandLoad / 100;
                    const payout = Math.round(lerp(d.minPay, d.maxPay, frac));
                    v.sandLoad = 0;
                    v.sandMissionActive = false;
                    v.bedTiltTimer = 1.8;
                    state.cash += payout;
                    state.stats.cashCollected += payout;
                    state.influence = clamp(state.influence + Math.round(6 + frac * 6), 0, 100);
                    spawnBurst(v.x - Math.sin(v.yaw) * 3.5, 1.5, v.z - Math.cos(v.yaw) * 3.5, '#eab308', 22, 10, 0.8);
                    sfx.tenderWin();
                    if (d.clearStars > 0 && state.stars > 0) {
                        state.stars = Math.max(0, state.stars - d.clearStars);
                        state.heat = state.stars === 0 ? 0 : state.stars * 24;
                        showToast(`🏛️ ${d.name}: +₹${payout.toLocaleString()} & Contractor Immunity cleared Heat!`, '#38bdf8');
                    } else {
                        showToast(`💰 ${d.name}: +₹${payout.toLocaleString()} Black-Market Cash!`, '#4ade80');
                        addHeat(22);
                    }
                    setNews(`SAND SYNDICATE: Truckload dumped at ${d.name} for ₹${payout.toLocaleString()}!`);
                } else if (!pillMsg) {
                    pillMsg = `🚚 SLOW DOWN / REVERSE TO DUMP AT ${d.name.toUpperCase()}!`;
                }
            }
        }
    }

    if (state.sandDumpyard) {
        const dy = state.sandDumpyard;
        const hasSand = sandRun;
        if (dy.beacon) {
            dy.beacon.visible = hasSand;
            if (hasSand) dy.beacon.rotation.y += dt * 1.4;
        }
        if (sandRun || (isTipper && v.dumpyardUnload)) {
            const distYard = dist2D(v.x, v.z, dy.x, dy.z);
            if (v.dumpyardUnload) {
                const u = v.dumpyardUnload;
                u.elapsed += dt;
                const prog = clamp(u.elapsed / u.duration, 0, 1);
                v.vx *= Math.pow(0.03, dt);
                v.vz *= Math.pow(0.03, dt);
                v.bedTiltTimer = 0.35;
                v.sandLoad = Math.max(0, u.startLoad * (1 - prog));
                if (Math.random() < dt * 16) {
                    spawnBurst(v.x - Math.sin(v.yaw) * 3.6, v.y + 1.2, v.z - Math.cos(v.yaw) * 3.6, '#eab308', 4, 5.5, 0.55);
                }
                pillMsg = `🚚 HYDRAULIC UNLOADING AT DUMPYARD: ${Math.round(prog * 100)}%`;
                if (prog >= 1.0) {
                    const frac = u.startLoad / 100;
                    const basePay = Math.round(frac * 50000);
                    const zeroSpillBonus = (!u.spilled && u.startLoad >= 90) ? 10000 : 0;
                    const mafiaBonus = (v.mafiasEliminated || 0) > 0 ? 12000 : 0;
                    const totalPay = basePay + zeroSpillBonus + mafiaBonus;
                    v.sandLoad = 0;
                    v.sandMissionActive = false;
                    v.hadSandRun = false;
                    v.sandSpilled = false;
                    v.mafiasEliminated = 0;
                    v.bedTiltTimer = 0;
                    v.dumpyardUnload = null;
                    for (let i = state.vehicles.length - 1; i >= 0; i--) {
                        if (state.vehicles[i].isSandRival) {
                            scene.remove(state.vehicles[i].root);
                            state.vehicles.splice(i, 1);
                        }
                    }

                    dy.stockScale = Math.min(1.65, dy.stockScale + 0.06 * frac);
                    if (dy.stockpile) dy.stockpile.scale.setScalar(dy.stockScale);

                    state.cash += totalPay;
                    state.stats.cashCollected += totalPay;
                    state.influence = clamp(state.influence + Math.round(8 + frac * 6), 0, 100);
                    sfx.tenderWin();
                    const bonusParts = [];
                    if (zeroSpillBonus > 0) bonusParts.push('₹10,000 Zero-Spill');
                    if (mafiaBonus > 0) bonusParts.push('₹12,000 Mafia Wiped Out');
                    const bonusStr = bonusParts.length ? ` (Incl. ${bonusParts.join(' + ')})` : '';
                    showToast(`🏗️ DUMPYARD UNLOADED! +₹${totalPay.toLocaleString()}${bonusStr}!`, '#4ade80');
                    setNews(`SAND BLACK MARKET: Massive river sand shipment stockpiled at Industrial Dumpyard (+₹${totalPay.toLocaleString()})!`);
                    if (ui.kabzaResultModal) {
                        ui.kabzaResultTitle.textContent = '🏆 SAND DELIVERY COMPLETE!';
                        ui.kabzaResultTitle.style.color = '#4ade80';
                        ui.kabzaResultDesc.textContent = `Delivered ${Math.round(u.startLoad)}% sand to storage! Reward: +₹${totalPay.toLocaleString()}${bonusStr}.`;
                        state.lastFailedMission = null;
                        ui.kabzaRetryBtn.style.display = 'none';
                        ui.kabzaResultModal.classList.add('visible');
                    }
                }
            } else if (distYard < dy.r) {
                if (v.sandLoad < MIN_SAND_DELIVERY) {
                    failSandMission(v, 'SAND WASTED! Not enough sand left for delivery!');
                    return;
                } else {
                    v.dumpyardUnload = {
                        elapsed: 0,
                        duration: 2.5,
                        startLoad: v.sandLoad,
                        spilled: v.sandSpilled
                    };
                }
            }
        }
    }

    if (ui.sandPill) {
        if (pillMsg) {
            ui.sandPill.textContent = pillMsg;
            ui.sandPill.classList.add('visible');
        } else {
            ui.sandPill.classList.remove('visible');
        }
    }
}

