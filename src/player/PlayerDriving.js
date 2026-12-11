import { WORLD_WEST, WORLD_EAST, WORLD_HALF, RIVER_WATER_Y } from '../config/constants.js';
import { clamp, lerp, normAngle } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, setNews, spawnComicPopup } from '../ui/Notifications.js';
import { spawnBurst } from '../systems/Pools.js';
import { getRiverTerrainHeight } from '../systems/Terrain.js';
import { pushOutOfBuildings, pushOutOfAircraft, sampleFlyoverSurface } from '../systems/Collision.js';
import { stepVehicleImpactMotion } from '../systems/VehicleCollision.js';
import { handleEnterExitVehicle } from '../entities/VehicleManager.js';
import { spillSandCargo } from '../missions/SandMining.js';
import { damagePlayer } from '../police/WantedSystem.js';
import { engine, keys, joy, state } from '../core/State.js';

export function updatePlayerDriving(dt, v) {
    const { camera, mats } = engine;
    const p = state.player;
    const sp = v.spec;
    v.boostTimer = Math.max(0, v.boostTimer - dt);

    let throttle = 0, steer = 0;
    if (keys['KeyW'] || keys['ArrowUp']) throttle += 1;
    if (keys['KeyS'] || keys['ArrowDown']) throttle -= 1;
    if (keys['KeyA'] || keys['ArrowLeft']) steer += 1;
    if (keys['KeyD'] || keys['ArrowRight']) steer -= 1;

    if (joy.active && Math.hypot(joy.dx, joy.dy) > 0.14) {
        const mag = Math.min(1, Math.hypot(joy.dx, joy.dy));
        const camFwdYaw = Math.atan2(v.x - camera.position.x, v.z - camera.position.z);
        const desYaw = camFwdYaw + Math.atan2(-joy.dx, -joy.dy);
        const diff = normAngle(desYaw - v.yaw);
        steer = clamp(diff * 2.3, -1, 1);
        throttle = Math.abs(diff) > 2.2 ? -mag * 0.65 : mag;
    }

    const boost = (keys['ShiftLeft'] || keys['ShiftRight']) ? 1.32 : 1.0;

    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    const rx = fz, rz = -fx;
    let fwd = v.vx * fx + v.vz * fz;
    let lat = v.vx * rx + v.vz * rz;

    const sandFrac = v.kind === 'tipper' ? clamp((v.sandLoad || 0) / 100, 0, 1) : 0;
    const effAccel = sp.accel * (1 - sandFrac * 0.42);
    const effMaxSpeed = sp.maxSpeed * (1 - sandFrac * 0.30);
    const effTurn = sp.turn * (1 - sandFrac * 0.32);

    if (v.grounded) {
        if (throttle > 0) fwd += throttle * effAccel * boost * dt;
        else if (throttle < 0) {
            if (fwd > 2) fwd += throttle * effAccel * 1.45 * dt;
            else fwd += throttle * effAccel * 0.65 * dt;
        } else {
            fwd *= Math.pow(0.18, dt);
        }

        if (v.kind === 'tipper' && v.sandLoad > 0 && v.x > 290 && Math.abs(fwd) > 14 && Math.abs(steer) > 0.55) {
            if (Math.random() < dt * 4.5) spillSandCargo(v, 2.5, false);
        }

        if (v.x > 294 && v.y <= RIVER_WATER_Y + 0.26 && Math.abs(fwd) < 9.8) {
            fwd *= Math.exp(-(2.2 + sandFrac * 3.1) * dt);
            if (Math.abs(fwd) > 1.5 && Math.random() < dt * 8) {
                const splashCol = v.y <= RIVER_WATER_Y + 0.04 ? '#7dd3fc' : '#4a3f35';
                spawnBurst(v.x, v.y + 0.25, v.z, splashCol, 2, 3.5, 0.35);
            }
        }
        fwd = clamp(fwd, -sp.rev, effMaxSpeed * boost);

        const sFactor = clamp(Math.abs(fwd) / 6.5, 0, 1);
        const dSign = fwd >= -1 ? 1 : -1;
        if (Math.abs(steer) > 0.01 && sFactor > 0.05) {
            v.yaw = normAngle(v.yaw + steer * effTurn * sFactor * dSign * dt);
        }

        const grip = (Math.abs(fwd) > 15 && Math.abs(steer) > 0.35) ? sp.drift : sp.grip;
        lat *= Math.exp(-grip * dt);
    }

    const nfx = Math.sin(v.yaw), nfz = Math.cos(v.yaw);
    const nrx = nfz, nrz = -nfx;
    v.vx = nfx * fwd + nrx * lat;
    v.vz = nfz * fwd + nrz * lat;

    v.x = clamp(v.x + v.vx * dt, WORLD_WEST + 8, WORLD_EAST - 8);
    v.z = clamp(v.z + v.vz * dt, -WORLD_HALF + 8, WORLD_HALF - 8);

    const surf = sampleFlyoverSurface(v.x, v.z, v.y);
    if (v.y > surf.h + 0.08 || v.vy > 0.1) {
        v.vy -= 28 * dt;
        v.y += v.vy * dt;
        v.grounded = false;
        v.airtime += dt;
        if (v.y <= surf.h) {
            v.y = surf.h;
            if (v.airtime > 0.38 && v.kind === 'tipper' && v.sandLoad > 0) {
                spillSandCargo(v, 10, true);
            }
            if (v.airtime > 0.52) {
                state.shake = Math.max(state.shake, 0.35);
                spawnBurst(v.x, v.y + 0.3, v.z, '#e2e8f0', 8, 7, 0.45);
                if (v._stuntEligible) {
                    state.cash += 250;
                    state.stats.cashCollected += 250;
                    state.stats.stuntsLanded = (state.stats.stuntsLanded || 0) + 1;
                    spawnComicPopup(v.x, v.y + 3.0, v.z, 'STUNT JUMP! +₹250', '#ff7a18');
                    setNews(`STUNT ALERT: Unlicensed ${v.spec.name} clears flyover gap at full speed!`);
                }
            }
            v.vy = 0; v.grounded = true; v.airtime = 0;
            v._stuntEligible = !!surf.onFlyover;
        }
    } else {
        const prevY = v.y;
        v.y = surf.h; v.grounded = true; v.airtime = 0;
        v._stuntEligible = !!surf.onFlyover;
        if (surf.onRamp && fwd > 7) {
            v.vy = Math.max(0, (v.y - prevY) / Math.max(0.008, dt)) * 0.9;
        }
    }
    if (ui.stuntPill) ui.stuntPill.classList.toggle('visible', !v.grounded && v.airtime > 0.22 && !!v._stuntEligible);

    pushOutOfBuildings(v, sp.radius, true);
    pushOutOfAircraft(v, sp.radius * 0.8, true);
    stepVehicleImpactMotion(v, dt, true);

    p.x = v.x; p.y = v.y; p.z = v.z; p.yaw = v.yaw;

    v.root.position.set(v.x, v.y, v.z);
    v.root.rotation.y = v.yaw;
    const leanDir = (v.kind === 'bike' || v.kind === 'cycle' || v.kind === 'scooter') ? 1 : -1;
    const targetRoll = clamp(leanDir * steer * (fwd / sp.maxSpeed) * sp.leanMax, -0.45, 0.45);
    let targetPitch = clamp(-throttle * 0.05, -0.08, 0.08) + sandFrac * 0.055;
    if (v.x > 286 && v.grounded && !surf.onRamp) {
        const fH = getRiverTerrainHeight(v.x + Math.sin(v.yaw) * 2.0, v.z + Math.cos(v.yaw) * 2.0);
        const bH = getRiverTerrainHeight(v.x - Math.sin(v.yaw) * 2.0, v.z - Math.cos(v.yaw) * 2.0);
        targetPitch -= clamp((fH - bH) / 4.0, -0.32, 0.32);
    }
    const vibY = v.vibTimer > 0 ? Math.sin(state.time * 70) * (v.vibAmp || 0) : 0;
    const rollRad = v.rollAngle || 0;
    const rollHalfW = sp.halfW || 1.0;
    const rollRoofH = (sp.comHeight || 0.7) * 2.45;
    const rollLift = Math.max(0, -rollRoofH * Math.cos(rollRad)) + rollHalfW * Math.abs(Math.sin(rollRad)) * 0.85;
    v.body.position.y = lerp(v.body.position.y, -sandFrac * 0.14 + vibY + rollLift, dt * 16);
    if (surf.onRamp) {
        const align = surf.axis === 'x' ? Math.sin(v.yaw) : -Math.cos(v.yaw);
        targetPitch -= align * Math.atan(surf.slope);
    } else if (!v.grounded) {
        targetPitch = clamp(-v.vy * 0.025, -0.35, 0.35);
    }
    const accelLoad = clamp((fwd - (v.prevFwd || fwd)) / Math.max(0.008, dt), -24, 24);
    v.prevFwd = fwd;
    const dynPitch = targetPitch - clamp(accelLoad * 0.0032, -0.075, 0.075) + (v.pitchKick || 0);
    const desiredRoll = Math.abs(v.rollAngle || 0) > 0.03 ? v.rollAngle : targetRoll;
    v.body.rotation.z = lerp(v.body.rotation.z, desiredRoll, Math.min(1, dt * 12));
    v.body.rotation.x = lerp(v.body.rotation.x, dynPitch, Math.min(1, dt * 11));
    v.wheels.forEach((w) => { w.rotation.x += fwd * dt * 1.5; });

    if (sp.isPedal && v.pedals) {
        v.pedals.rotation.x += fwd * dt * 1.8;
        p.rig.legL.rotation.x = -0.95 + Math.sin(v.pedals.rotation.x) * 0.45;
        p.rig.legR.rotation.x = -0.95 - Math.sin(v.pedals.rotation.x) * 0.45;
        if (p.rig.kneeL) p.rig.kneeL.rotation.x = 1.05 - Math.sin(v.pedals.rotation.x) * 0.35;
        if (p.rig.kneeR) p.rig.kneeR.rotation.x = 1.05 + Math.sin(v.pedals.rotation.x) * 0.35;
    }

    if (v.scoop) v.scoop.rotation.x = lerp(v.scoop.rotation.x, boost > 1.1 ? -0.35 : 0, dt * 8);
    if (v.beaconA) {
        const fl = Math.floor(state.time * 11) % 2 === 0;
        v.beaconA.material = fl ? mats.redGlow : (v.kind === 'police' ? mats.blueGlow : mats.amberGlow);
        if (v.beaconB) v.beaconB.material = fl ? mats.blueGlow : mats.redGlow;
    }

    sfx.setEngine(true, fwd / sp.maxSpeed, v.kind);

    if (v.hp <= 0) {
        sfx.crash(true);
        spawnBurst(v.x, v.y + 1.5, v.z, '#f97316', 24, 14, 0.85);
        showToast(`💥 ${v.spec.name} WRECKED! Bailing out!`, '#f87171');
        v.hp = 15;
        handleEnterExitVehicle();
        damagePlayer(20);
    }
}

