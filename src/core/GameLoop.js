import { COSTS, IDLE_NEWS, RIVER_WATER_Y } from '../config/constants.js';
import { lerp, dist2D, pick, rand } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, setNews } from '../ui/Notifications.js';
import { spawnBurst, updateParticles } from '../systems/Pools.js';
import { updatePlayerFlying, updateAllAircraft } from '../entities/Aircraft.js';
import { updatePlayerOnFoot } from '../player/PlayerMovement.js';
import { updatePlayerDriving } from '../player/PlayerDriving.js';
import { updateMouseAimAndVisuals } from '../player/PlayerCombat.js';
import { updateSandMining } from '../missions/SandMining.js';
import { updateBribeOffices } from '../missions/BribeOffices.js';
import { updateKabzaMission } from '../missions/KabzaMission.js';
import { updatePaperLeakMission } from '../missions/PaperLeakMission.js';
import { updateChaiStalls } from '../world/ChaiStalls.js';
import { updateDestructibleShops } from '../world/DestructibleShops.js';
import { updateHaftaVasuli } from '../missions/HaftaVasuli.js';
import { updateStreetPoliceBribe } from '../player/PlayerActions.js';
import { updateBullets, updateBombs } from '../police/WeaponsSim.js';
import { addHeat, triggerRecovery } from '../police/WantedSystem.js';
import { updateTrafficAndPoliceVehicles, updateBarricades } from '../npc/Traffic.js';
import { updateNpcs } from '../npc/NPCBehavior.js';
import { updateCashNotes, updateCashPickups } from '../npc/NPCManager.js';
import { updateMission } from '../missions/MissionManager.js';
import { updateWestTrain, updateWestSkyscraper, updateWestTowerFire } from '../world/WestIsland.js';
import { updateCamera } from './Camera.js';
import { syncHUD } from '../ui/HUD.js';
import { engine, state } from './State.js';

export function updateSimulation(dt) {
    const { sunLight } = engine;
    state.time += dt;
    updateMouseAimAndVisuals(dt);
    updateSandMining(dt);
    updateBribeOffices(dt);
    updateStreetPoliceBribe();
    updateKabzaMission(dt);
    updatePaperLeakMission(dt);
    updateChaiStalls(dt);
    updateDestructibleShops(dt);
    updateHaftaVasuli(dt);
    for (const tr of state.swayingTrees) {
        tr.group.rotation.z = Math.sin(state.time * 1.45 + tr.phase) * 0.035;
        tr.group.rotation.x = Math.cos(state.time * 1.15 + tr.phase) * 0.025;
    }
    state.shake = Math.max(0, state.shake - dt * 2.5);
    state.newsTimer -= dt;
    if (state.newsTimer <= 0) setNews(pick(IDLE_NEWS));

    const p = state.player;
    if (state.mode === 'PLAYING' && !state.kabza && !state.paperLeak && !(p.vehicle && p.vehicle.sandMissionActive) && !state.mission && !p.aircraft && !p._trainHitKill) {
        if (state._missionHintCd === undefined) state._missionHintCd = 18;
        state._missionHintCd -= dt;
        if (state._missionHintCd <= 0) {
            state._missionHintCd = rand(28, 40);
            if (!ui.toast || !ui.toast.classList.contains('visible')) {
                showToast(pick([
                    '🖨️ Go to Printing Press to do Paper Leak',
                    '🏚️ Go to Vacant Plot to do Land Grab',
                    '⏳ Go to JCB in beach with Dumper Truck to do Sand Theft'
                ]), '#facc15');
            }
        }
    }
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.attackAnim = Math.max(0, p.attackAnim - dt);
    p.shootCd = Math.max(0, (p.shootCd || 0) - dt);
    p.bombCd = Math.max(0, (p.bombCd || 0) - dt);
    p.bribeCd = Math.max(0, (p.bribeCd || 0) - dt);
    p.flareCd = Math.max(0, (p.flareCd || 0) - dt);
    p.invuln = Math.max(0, p.invuln - dt);

    if (p.aircraft) {
        updatePlayerFlying(dt, p.aircraft);
    } else if (!p.vehicle) {
        updatePlayerOnFoot(dt);
    } else {
        updatePlayerDriving(dt, p.vehicle);
    }
    updateAllAircraft(dt);
    if (engine.playerShadowMesh && (p.vehicle || p.aircraft)) {
        engine.playerShadowMesh.visible = false;
    }

    const px = p.aircraft ? p.aircraft.x : (p.vehicle ? p.vehicle.x : p.x);
    const py = p.aircraft ? p.aircraft.y : (p.vehicle ? p.vehicle.y : p.y);
    const pz = p.aircraft ? p.aircraft.z : (p.vehicle ? p.vehicle.z : p.z);
    if (sunLight) {
        sunLight.position.set(px + 42, 68, pz + 34);
        sunLight.target.position.set(px, 0, pz);
    }

    state.nearVeh = null;
    state.nearAircraft = null;
    if (!p.vehicle && !p.aircraft) {
        let bestAD = 8.5;
        for (const a of state.aircraft) {
            const d = dist2D(p.x, p.z, a.x, a.z);
            if (d < bestAD) { bestAD = d; state.nearAircraft = a; }
        }
        let bestD = 7.2;
        for (const v of state.vehicles) {
            if (v.dead || v.hp <= 0) continue;
            const d = dist2D(p.x, p.z, v.x, v.z);
            if (d < bestD) { bestD = d; state.nearVeh = v; }
        }
    }
    if (p.aircraft && !p.aircraft.crashing && !p.aircraft.dead) {
        const ctrlHint = p.aircraft.spec.isHeli ? 'W/S Move • A/D Turn • Space Up • [shift] Down • [L] Land' : 'W/S move • A/D Turn • Space Up • Shift Down • [L] Land';
        ui.enterPill.textContent = `${p.aircraft.spec.icon} ${ctrlHint} • [F] Exit`;
        ui.enterPill.classList.add('visible');
    } else if (!p.aircraft && state.nearAircraft) {
        ui.enterPill.textContent = `${state.nearAircraft.spec.icon} [F] Fly ${state.nearAircraft.spec.name}`;
        ui.enterPill.classList.add('visible');
    } else if (p.vehicle) {
        ui.enterPill.textContent = `🚶 [F] Exit ${p.vehicle.spec.name}`;
        ui.enterPill.classList.add('visible');
    } else if (state.nearVeh) {
        const lbl = state.nearVeh.driver ? `Steal ${state.nearVeh.spec.name}` : `Enter ${state.nearVeh.spec.name}`;
        ui.enterPill.textContent = `🚗 [F] ${lbl}`;
        ui.enterPill.classList.add('visible');
    } else {
        ui.enterPill.classList.remove('visible');
    }

    if (p.vehicle) {
        for (const g of state.garages) {
            g.cd = Math.max(0, g.cd - dt);
            if (g.cd <= 0 && p.vehicle.hp < p.vehicle.maxHp && dist2D(px, pz, g.x, g.z) < g.r) {
                if (state.cash >= COSTS.REPAIR) {
                    state.cash -= COSTS.REPAIR;
                    p.vehicle.hp = p.vehicle.maxHp;
                    p.hp = p.maxHp;
                    g.cd = 4.0;
                    sfx.cash();
                    showToast('🔧 Vehicle Repaired & Health Restored (-₹300)', '#4ade80');
                }
            }
        }
    }

    p.inRally = false;
    if (state.heat > 0) {
        const nearCop = state.vehicles.some(v => v.isPolicePatrol && v.friendlyTimer <= 0 && dist2D(px, pz, v.x, v.z) < 58)
            || state.npcs.some(n => n.role === 'cop' && n.state !== 'DOWN' && n.friendlyTimer <= 0 && dist2D(px, pz, n.x, n.z) < 35);
        if (!nearCop) {
            const minFloor = state.stars >= 4 ? 90 : (state.stars === 3 ? 68 : 0);
            state.heat = Math.max(minFloor, state.heat - 2.6 * dt);
            addHeat(0);
        }
    }
    if (ui.rallyPill) ui.rallyPill.classList.remove('visible');

    // Health loss when player is deep in sea/river water (fast drain if aircraft falls in water)
    const inSeaBounds = px > 294 || px < -294 || pz > 300 || pz < -300;
    const inDeepWater = p.aircraft
        ? (py <= RIVER_WATER_Y - 0.25 && inSeaBounds)
        : (py <= RIVER_WATER_Y - 0.55 && (px > 294 || px < -294));
    if (state.mode === 'PLAYING' && inDeepWater) {
        const drainRate = p.aircraft ? 22.0 : (p.vehicle ? 3.5 : 4.5);
        p.hp = Math.max(0, p.hp - drainRate * dt);
        p._waterWarnCd = Math.max(0, (p._waterWarnCd || 0) - dt);
        if (Math.random() < dt * (p.aircraft ? 12 : 7)) {
            spawnBurst(px, RIVER_WATER_Y + 0.25, pz, '#7dd3fc', p.aircraft ? 4 : 2, p.aircraft ? 5.2 : 3.2, 0.4);
        }
        if (p._waterWarnCd <= 0) {
            p._waterWarnCd = p.aircraft ? 1.8 : 2.6;
            showToast(
                p.aircraft
                    ? '🌊 Aircraft in water! Health draining fast!'
                    : '🌊 Deep Sea Water! Health draining — get back to shore!',
                '#38bdf8'
            );
        }
        if (p.hp <= 0) {
            triggerRecovery('WASTED');
        }
    }

    for (const v of state.vendors) {
        if (v.knockedTimer > 0) {
            v.knockedTimer = Math.max(0, v.knockedTimer - dt);
            v.mesh.rotation.z = lerp(v.mesh.rotation.z, 1.35, dt * 6);
        } else {
            v.mesh.rotation.z = lerp(v.mesh.rotation.z, 0, dt * 5);
            if (v.blockingTimer > 0) {
                v.blockingTimer = Math.max(0, v.blockingTimer - dt);
                v.x = lerp(v.x, v.blockX, dt * 4.5);
                v.z = lerp(v.z, v.blockZ, dt * 4.5);
            } else {
                v.x = lerp(v.x, v.homeX, dt * 2.5);
                v.z = lerp(v.z, v.homeZ, dt * 2.5);
            }
            v.mesh.position.set(v.x, 0, v.z);
        }
    }

    state.bandhFlares.length = 0;

    updateBullets(dt);
    updateBombs(dt);
    updateTrafficAndPoliceVehicles(dt, px, py, pz);
    updateWestTrain(dt);
    updateWestSkyscraper(dt);
    updateWestTowerFire(dt);
    updateBarricades(dt, px, py, pz);
    updateNpcs(dt, px, py, pz);
    updateCashNotes(dt);
    updateCashPickups(dt, px, pz);
    updateMission(dt, px, pz);
    updateParticles(dt);

    sunLight.position.set(px + 62, 90, pz + 50);
    sunLight.target.position.set(px, 0, pz);

    updateCamera(dt, px, py, pz);
    syncHUD();
}

