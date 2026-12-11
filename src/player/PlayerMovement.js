import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { WORLD_WEST, WORLD_EAST, WORLD_HALF } from '../config/constants.js';
import { clamp, lerp, normAngle, lerpAngle } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, spawnComicPopup } from '../ui/Notifications.js';
import { spawnBurst } from '../systems/Pools.js';
import { damagePlayer, triggerRecovery } from '../police/WantedSystem.js';
import { updateWeaponUI } from '../ui/HUD.js';
import { pushOutOfBuildings, pushOutOfVehicles, sampleFlyoverSurface } from '../systems/Collision.js';
import { deployParachute } from '../entities/VehicleManager.js';
import {
    resolveCombatStrikeHit,
    performKickAttack,
    performPunchAttack,
    spawnBombProjectile
} from './PlayerCombat.js';
import { engine, keys, joy, aimState, state, _tmpV3A, _tmpV3B, _tmpV3C } from '../core/State.js';

function _animSmooth(edge0, edge1, x) {
    const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
}

function _animDamp(cur, target, rate, dt) {
    if (THREE.MathUtils && THREE.MathUtils.damp) {
        return THREE.MathUtils.damp(cur, target, rate, dt);
    }
    return cur + (target - cur) * (1 - Math.exp(-rate * dt));
}

function _solveArmPunchIK(zFist, yRel) {
    const L1 = 0.44, L2 = 0.42;
    const maxD = L1 + L2 - 0.002;
    const minD = Math.abs(L1 - L2) + 0.08;
    let z = zFist, y = yRel;
    let d = Math.hypot(z, y);
    if (d > maxD) { z *= maxD / d; y *= maxD / d; d = maxD; }
    if (d < minD) { z *= minD / d; y *= minD / d; d = minD; }
    const cosTe = clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
    const elbow = Math.min(-0.087, -Math.acos(cosTe));
    const phi = Math.atan2(z, -y);
    const cosPsi = clamp((d * d + L1 * L1 - L2 * L2) / (2 * d * L1), -1, 1);
    const psi = Math.acos(cosPsi);
    const shoulder = -(phi - psi);
    return { shoulder, elbow };
}

function _strikeBell(t, start, peak, end) {
    if (t <= start || t >= end) return 0;
    if (t < peak) return _animSmooth(start, peak, t);
    return 1 - _animSmooth(peak, end, t);
}

function _applyStraightPunchPose(isLeft, powerScale, prog, st, pose) {
    const driveSign = isLeft ? 1 : -1;
    const zChamber = 0.365, yChamber = -0.275;
    const zPeak = 0.858, yPeak = -0.015;
    const missShift = (st.missOverextend || 0) * 0.010;

    let pSh, pEl, pTuckZ, pScapZ, twistY, pelvYaw, leanX, pPelvisZ, pPelvisDrop, pronateY;
    let guardKeep = 1.0;

    if (prog < 0.22) {
        const t1 = prog / 0.22;
        const e1 = 1 - Math.pow(1 - t1, 2.5);
        const ch = _solveArmPunchIK(zChamber, yChamber);
        pSh = ch.shoulder;
        pEl = ch.elbow;
        pTuckZ = -driveSign * 0.14 * e1;
        pScapZ = -0.05 * e1;
        twistY = -driveSign * 0.22 * powerScale * e1;
        pelvYaw = -driveSign * 0.11 * powerScale * e1;
        leanX = 0.02 * e1;
        pPelvisZ = -0.02 * e1;
        pPelvisDrop = 0.025 * e1;
        pronateY = 0;
    } else if (prog <= 0.50) {
        const t2 = clamp((prog - 0.22) / 0.26, 0, 1);
        const e2 = 1 - Math.pow(1 - t2, 3);
        const ik = _solveArmPunchIK(
            lerp(zChamber, zPeak + missShift, e2),
            lerp(yChamber, yPeak, e2)
        );
        pSh = ik.shoulder;
        pEl = ik.elbow;
        pTuckZ = lerp(-driveSign * 0.14, driveSign * (0.22 + 0.04 * powerScale), e2);
        pScapZ = lerp(-0.05, 0.13 * powerScale, e2);
        twistY = lerp(-driveSign * 0.22 * powerScale, driveSign * 0.38 * powerScale, e2);
        pelvYaw = lerp(-driveSign * 0.11 * powerScale, driveSign * 0.25 * powerScale, e2);
        leanX = lerp(0.02, 0.16 * powerScale, e2);
        pPelvisZ = 0.075 * powerScale * e2;
        pPelvisDrop = (0.045 * powerScale) * e2;
        pronateY = -driveSign * 0.85 * e2;
    } else {
        const retT = _animSmooth(0.50, 0.85, prog);
        const unwindT = _animSmooth(0.52, 0.90, prog);
        const overBell = _strikeBell(prog, 0.50, 0.58, 0.72) * missShift;
        const ik = _solveArmPunchIK(
            lerp(zPeak, zChamber, retT) + overBell,
            lerp(yPeak, yChamber + 0.02, retT)
        );
        pSh = ik.shoulder;
        pEl = ik.elbow;
        pTuckZ = lerp(driveSign * (0.22 + 0.04 * powerScale), driveSign * 0.08, retT);
        pScapZ = lerp(0.13 * powerScale, 0, retT);
        twistY = driveSign * 0.38 * powerScale * (1 - unwindT);
        pelvYaw = driveSign * 0.25 * powerScale * (1 - unwindT);
        leanX = 0.16 * powerScale * (1 - unwindT);
        pPelvisZ = 0.075 * powerScale * (1 - unwindT);
        pPelvisDrop = (0.045 * powerScale) * (1 - unwindT);
        pronateY = -driveSign * 0.85 * (1 - retT);
        guardKeep = 1 - _animSmooth(0.85, 1.00, prog);
    }

    pose.pelvisY -= pPelvisDrop;
    pose.pelvisZ += pPelvisZ;
    pose.pelvisYaw += pelvYaw;
    pose.spineY = lerp(pose.spineY, twistY, guardKeep);
    pose.shoulderY += twistY * 0.65;
    pose.spineX = lerp(pose.spineX, pose.spineX + leanX, guardKeep);
    pose.headY = -(pose.spineY + pose.pelvisYaw) * 0.92;
    pose.headX = -leanX * 0.45;

    if (isLeft) {
        pose.armLX = lerp(pose.armLX, pSh, guardKeep);
        pose.armLZ = lerp(pose.armLZ, pTuckZ, guardKeep);
        pose.armLZPos = lerp(pose.armLZPos, pScapZ, guardKeep);
        pose.elbowL = lerp(pose.elbowL, pEl, guardKeep);
        pose.handLY = lerp(pose.handLY, pronateY, guardKeep);
        pose.armRX = lerp(pose.armRX, -0.78, guardKeep);
        pose.armRZ = lerp(pose.armRZ, -0.34, guardKeep);
        pose.elbowR = lerp(pose.elbowR, -1.85, guardKeep);
    } else {
        pose.armRX = lerp(pose.armRX, pSh, guardKeep);
        pose.armRZ = lerp(pose.armRZ, pTuckZ, guardKeep);
        pose.armRZPos = lerp(pose.armRZPos, pScapZ, guardKeep);
        pose.elbowR = lerp(pose.elbowR, pEl, guardKeep);
        pose.handRY = lerp(pose.handRY, pronateY, guardKeep);
        pose.armLX = lerp(pose.armLX, -0.78, guardKeep);
        pose.armLZ = lerp(pose.armLZ, 0.34, guardKeep);
        pose.elbowL = lerp(pose.elbowL, -1.85, guardKeep);
    }
}

export function updatePlayerOnFoot(dt) {
    const { camera } = engine;
    const p = state.player;

    if (p.attackCd > 0) p.attackCd = Math.max(0, p.attackCd - dt);
    if (p.attackAnim > 0) p.attackAnim = Math.max(0, p.attackAnim - dt);
    if (p.comboTimer > 0) p.comboTimer = Math.max(0, p.comboTimer - dt);
    if (p.parryTimer > 0) p.parryTimer = Math.max(0, p.parryTimer - dt);
    if (p.counterReadyTimer > 0) p.counterReadyTimer = Math.max(0, p.counterReadyTimer - dt);
    if (p._trainHitKill) {
        p._trainHitTimer = (p._trainHitTimer || 0) + dt;
        p.vy -= 26 * dt;
        p.x = clamp(p.x + p.vx * dt, WORLD_WEST + 6, WORLD_EAST - 6);
        p.z = clamp(p.z + p.vz * dt, -WORLD_HALF + 6, WORLD_HALF - 6);
        const surf = sampleFlyoverSurface(p.x, p.z, p.y);
        p.y += p.vy * dt;
        if (p.rig && p.rig.root) {
            p.rig.root.position.set(p.x, Math.max(surf.h, p.y), p.z);
            p.rig.root.rotation.x += 7.5 * dt;
            p.rig.root.rotation.z += 5.5 * dt;
        }
        if ((p.y <= surf.h && p._trainHitTimer > 0.25) || p._trainHitTimer >= 1.35) {
            p.y = surf.h;
            p.vx = 0; p.vy = 0; p.vz = 0;
            const isFatal = !!p._trainHitFatal;
            p._trainHitKill = false;
            p._trainHitFatal = false;
            if (p.rig && p.rig.root) p.rig.root.rotation.set(0, p.yaw, 0);
            if (isFatal) triggerRecovery('WASTED');
        }
        return;
    }
    if (p.dodgeTimer > 0) p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.hp > 0 && p.hp < p.maxHp && ((state.time || 0) - (p.lastHurtAt || -99)) > 5.0) {
        p.hp = Math.min(p.maxHp, p.hp + 3.5 * dt);
    }
    if (p.combatStanceTimer > 0) p.combatStanceTimer = Math.max(0, p.combatStanceTimer - dt);
    if (p.gunAimTimer > 0) p.gunAimTimer = Math.max(0, p.gunAimTimer - dt);
    p.gunRecoil = (p.gunRecoil || 0) * Math.exp(-20 * dt);
    if (p.reloadTimer > 0) {
        p.reloadTimer = Math.max(0, p.reloadTimer - dt);
        if (p.reloadTimer <= 0) {
            const needed = p.magSize - p.magAmmo;
            const load = Math.min(needed, p.ammoGun);
            p.magAmmo += load;
            p.ammoGun -= load;
            sfx.reloadClick();
            updateWeaponUI();
        }
    }
    if (p.bombThrowAnim) {
        p.bombThrowAnim.elapsed += dt;
        const btProg = p.bombThrowAnim.elapsed / p.bombThrowAnim.duration;
        if (!p.bombThrowAnim.released && btProg >= 0.42) {
            p.bombThrowAnim.released = true;
            let hx = p.x + Math.sin(p.yaw) * 0.6, hy = p.y + 1.65, hz = p.z + Math.cos(p.yaw) * 0.6;
            if (p.rig && p.rig.handR) {
                const hp = new THREE.Vector3();
                p.rig.handR.getWorldPosition(hp);
                hx = hp.x; hy = hp.y; hz = hp.z;
            }
            spawnBombProjectile(hx, hy, hz, p.bombThrowAnim.targetX, p.bombThrowAnim.targetY, p.bombThrowAnim.targetZ);
        }
        if (btProg >= 1.0) p.bombThrowAnim = null;
    }
    if (p.bufferTimer > 0) {
        p.bufferTimer = Math.max(0, p.bufferTimer - dt);
        if (p.bufferTimer <= 0) p.bufferedAttack = null;
    }

    p.handRecoilL = (p.handRecoilL || 0) * Math.exp(-22 * dt);
    p.handRecoilR = (p.handRecoilR || 0) * Math.exp(-22 * dt);
    p.bodyRecoilX = (p.bodyRecoilX || 0) * Math.exp(-16 * dt);
    p.bodyRecoilY = (p.bodyRecoilY || 0) * Math.exp(-16 * dt);
    p.guardRecoil = (p.guardRecoil || 0) * Math.exp(-18 * dt);

    if (p.attackCd <= 0 && p.bufferedAttack) {
        const nextAtk = p.bufferedAttack;
        p.bufferedAttack = null;
        p.bufferTimer = 0;
        if (nextAtk === 'kick') performKickAttack();
        else performPunchAttack();
    }

    if (p.strike) {
        if (p.hitstopTimer > 0) {
            p.hitstopTimer = Math.max(0, p.hitstopTimer - dt);
        } else {
            p.strike.elapsed += dt;
        }
        const sProg = clamp(p.strike.elapsed / p.strike.duration, 0, 1);

        const impT = p.strike.impactAt || 0.50;
        const lungeCurve = _animSmooth(impT * 0.30, impT * 0.96, sProg);
        const lungeDelta = lungeCurve - p.strike.lungeApplied;
        if (lungeDelta > 0) {
            const lungeMag = (p.strike.cfg.lunge || 4.0) * lungeDelta;
            p.vx += Math.sin(p.yaw) * lungeMag;
            p.vz += Math.cos(p.yaw) * lungeMag;
            p.strike.lungeApplied = lungeCurve;
        }

        if (!p.strike.hitFired && sProg >= p.strike.impactAt) {
            resolveCombatStrikeHit(p.strike);
        }

        if (sProg >= 1.0) {
            p.strike = null;
        }
    }

    p.isBlocking = false;

    let inX = 0, inY = 0;
    if (keys['KeyW'] || keys['ArrowUp']) inY += 1;
    if (keys['KeyS'] || keys['ArrowDown']) inY -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) inX += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) inX -= 1;
    if (joy.active && Math.hypot(joy.dx, joy.dy) > 0.14) {
        inX = joy.dx; inY = -joy.dy;
    }

    const camFwd = _tmpV3A.set(p.x - camera.position.x, 0, p.z - camera.position.z);
    if (camFwd.lengthSq() < 0.01) camFwd.set(0, 0, 1);
    camFwd.normalize();
    const camRight = _tmpV3B.set(-camFwd.z, 0, camFwd.x);

    const moveDir = _tmpV3C.set(0, 0, 0)
        .addScaledVector(camFwd, inY)
        .addScaledVector(camRight, inX);
    const mag = Math.min(1, moveDir.length());
    if (mag > 0.05) moveDir.normalize();

    const sprint = (keys['ShiftLeft'] || keys['ShiftRight']) ? 1.55 : 1.0;
    const guardMult = p.isBlocking ? 0.52 : 1.0;
    const strikeMoveMult = p.strike ? (p.strike.cfg.type.includes('kick') ? 0.65 : 0.82) : 1.0;
    const moveSpd = 10.5 * sprint * guardMult * strikeMoveMult;

    const targetVx = moveDir.x * moveSpd * mag;
    const targetVz = moveDir.z * moveSpd * mag;
    const velRate = mag > 0.05 ? 12.5 : 10.5;
    p.vx = _animDamp(p.vx, targetVx, velRate, dt);
    p.vz = _animDamp(p.vz, targetVz, velRate, dt);

    let turnDiff = 0;
    const isAimingNow = aimState.isAiming;
    if (isAimingNow) {
        const camAimYaw = Math.atan2(camFwd.x, camFwd.z);
        turnDiff = normAngle(camAimYaw - p.yaw);
        p.yaw = lerpAngle(p.yaw, camAimYaw, 1 - Math.exp(-16 * dt));
    } else if (mag > 0.08) {
        const desiredYaw = Math.atan2(moveDir.x, moveDir.z);
        turnDiff = normAngle(desiredYaw - p.yaw);
        const turnSpeed = p.strike ? 9.0 : (p.isBlocking ? 10.0 : 13.5);
        p.yaw = lerpAngle(p.yaw, desiredYaw, 1 - Math.exp(-turnSpeed * dt));
    } else if (p.strike && p.strike.targetYaw !== null) {
        const sProg = p.strike.elapsed / p.strike.duration;
        if (sProg < p.strike.impactAt + 0.08) {
            p.yaw = lerpAngle(p.yaw, p.strike.targetYaw, 1 - Math.exp(-16 * dt));
        }
    }

    p.x = clamp(p.x + p.vx * dt, WORLD_WEST + 6, WORLD_EAST - 6);
    p.z = clamp(p.z + p.vz * dt, -WORLD_HALF + 6, WORLD_HALF - 6);
    pushOutOfBuildings(p, 0.75, false);
    pushOutOfVehicles(p, 0.55);

    const surf = sampleFlyoverSurface(p.x, p.z, p.y);
    if (surf.onTower) p._fellFromTower = true;
    if (keys['Space'] && p.y <= surf.h + 0.16 && !p.parachute && p.vy <= 0.1) {
        p.vy = 9.8;
        p.y = surf.h + 0.2;
        p._peakFallY = p.y;
    }
    if (p.y > surf.h + 0.15) {
        p._peakFallY = Math.max(p._peakFallY ?? p.y, p.y);
        if (!p.parachute && !p._fellFromTower && p.y > surf.h + 10.0 && p.vy < -8.0) {
            deployParachute(p);
            showToast('🪂 Auto-Parachute Deployed!', '#facc15');
        }
        if (p.parachute) {
            const dive = keys['ShiftLeft'] || keys['ShiftRight'];
            p.vy = Math.max(dive ? -13.0 : -7.2, p.vy - 12 * dt);
            const turnIn = ((keys['KeyA'] || keys['ArrowLeft']) ? 1 : 0) - ((keys['KeyD'] || keys['ArrowRight']) ? 1 : 0);
            p.yaw += turnIn * 1.9 * dt;
            const glideFwd = (keys['KeyW'] || keys['ArrowUp']) ? 16.0 : ((keys['KeyS'] || keys['ArrowDown']) ? 3.5 : 9.5);
            p.vx = lerp(p.vx, Math.sin(p.yaw) * glideFwd, dt * 2.5);
            p.vz = lerp(p.vz, Math.cos(p.yaw) * glideFwd, dt * 2.5);
            if (p.parachuteMesh) p.parachuteMesh.rotation.z = lerp(p.parachuteMesh.rotation.z, turnIn * 0.22, dt * 5);
        } else {
            p.vy -= 26 * dt;
        }
        p.y = Math.max(surf.h, p.y + p.vy * dt);
    } else {
        if (p.parachute) {
            p.parachute = false;
            if (p.parachuteMesh) p.parachuteMesh.visible = false;
            showToast('🪂 Landed safely!', '#4ade80');
        } else if (p._fellFromTower) {
            const fallDist = (p._peakFallY ?? surf.h) - surf.h;
            if (fallDist > 5.0) {
                const rawDmg = Math.round(clamp((fallDist - 4.0) * 5.2, 24, 150));
                const hpBefore = p.hp;
                damagePlayer(rawDmg);
                const actualLoss = Math.max(1, Math.round(hpBefore - p.hp));
                sfx.crash(false);
                state.shake = Math.max(state.shake, 0.45);
                spawnBurst(p.x, surf.h + 0.3, p.z, '#94a3b8', 10, 8, 0.35);
                spawnComicPopup(p.x, surf.h + 2.2, p.z, `💥 -${actualLoss} HP FALL!`, '#ef4444');
                showToast(`🤕 Hard fall from tower! -${actualLoss} HP`, '#ef4444');
            }
        }
        p._peakFallY = surf.h;
        if (!surf.onTower) p._fellFromTower = false;
        p.y = surf.h; p.vy = 0;
    }

    p.rig.root.position.set(p.x, p.y, p.z);
    p.rig.root.rotation.y = p.yaw;
    if (engine.playerShadowMesh) {
        const sh = engine.playerShadowMesh;
        const vis = !p.vehicle && !p.aircraft && (!p.rig || p.rig.root.visible);
        sh.visible = vis;
        if (vis) {
            const hAbove = Math.max(0, p.y - surf.h);
            const sc = clamp(1 - hAbove * 0.08, 0.35, 1.0);
            sh.position.set(p.x, surf.h + 0.035, p.z);
            sh.scale.set(sc, 1, sc);
        }
    }
    if (p.rig.lathiMesh) p.rig.lathiMesh.visible = (p.weapon === 2);

    const spd = Math.hypot(p.vx, p.vz);
    const targetLoco = clamp(spd / 10.5, 0, 1.55);
    p.locoBlend = _animDamp(p.locoBlend || 0, targetLoco, spd > 0.4 ? 11 : 13, dt);
    p.turnLean = _animDamp(p.turnLean || 0, clamp(turnDiff * clamp(spd / 9, 0, 1) * 0.18, -0.18, 0.18), 10, dt);

    const walkW = clamp(p.locoBlend / 0.45, 0, 1);
    const runW = clamp((p.locoBlend - 0.92) / 0.62, 0, 1);
    const idleW = 1 - walkW;
    const stanceW = clamp((p.combatStanceTimer || 0) / 0.55, 0, 1);

    const strideLen = lerp(1.62, 2.28, runW);
    if (spd > 0.25) {
        p.walkCycle += (spd * dt / strideLen) * Math.PI;
    }

    const pose = {
        pelvisY: 0.85, pelvisX: 0, pelvisZ: 0, pelvisYaw: 0, pelvisRoll: 0,
        spineX: 0, spineY: 0, spineZ: 0,
        shoulderY: 0, shoulderZ: 0,
        headX: 0, headY: 0, headZ: 0,
        legLX: 0, legLZ: 0, kneeL: 0.04, footL: 0,
        legRX: 0, legRZ: 0, kneeR: 0.04, footR: 0,
        armLX: 0.03, armLZ: 0.07, armLZPos: 0, elbowL: -0.20, handLX: 0, handLY: 0, handLZ: 0,
        armRX: 0.03, armRZ: -0.07, armRZPos: 0, elbowR: -0.20, handRX: 0, handRY: 0, handRZ: 0
    };

    if (idleW > 0.001) {
        const breath = Math.sin(state.time * 2.1);
        const sway = Math.sin(state.time * 1.15);
        const bob = Math.sin(state.time * 5.2);

        const casualPelvisY = 0.85 + breath * 0.006;
        const casualSpineX = 0.02 + breath * 0.018;
        const casualArmLX = 0.03 + breath * 0.015;
        const casualArmRX = 0.03 - breath * 0.015;

        const readyPelvisY = 0.815 + bob * 0.012;
        const readySpineX = 0.11 + bob * 0.015;
        const readySpineY = -0.24;
        const readyLegLX = -0.14, readyKneeL = 0.24;
        const readyLegRX = 0.16, readyKneeR = 0.26;
        const readyArmLX = -0.78 + bob * 0.03, readyArmLZ = 0.28, readyElbowL = -1.32;
        const readyArmRX = -0.68 - bob * 0.03, readyArmRZ = -0.26, readyElbowR = -1.42;

        pose.pelvisY = lerp(pose.pelvisY, lerp(casualPelvisY, readyPelvisY, stanceW), idleW);
        pose.pelvisX += sway * 0.012 * (1 - stanceW) * idleW;
        pose.pelvisYaw += (-0.12 * stanceW + sway * 0.02 * (1 - stanceW)) * idleW;
        pose.spineX += lerp(casualSpineX, readySpineX, stanceW) * idleW;
        pose.spineY += readySpineY * stanceW * idleW;
        pose.headY += (-readySpineY * 0.85) * stanceW * idleW;
        pose.headX += (-0.06 * stanceW) * idleW;

        pose.legLX = lerp(pose.legLX, lerp(0.02, readyLegLX, stanceW), idleW);
        pose.legRX = lerp(pose.legRX, lerp(-0.02, readyLegRX, stanceW), idleW);
        pose.legLZ = lerp(pose.legLZ, lerp(0.03, 0.06, stanceW), idleW);
        pose.legRZ = lerp(pose.legRZ, lerp(-0.03, -0.06, stanceW), idleW);
        pose.kneeL = lerp(pose.kneeL, lerp(0.05, readyKneeL, stanceW), idleW);
        pose.kneeR = lerp(pose.kneeR, lerp(0.05, readyKneeR, stanceW), idleW);

        pose.armLX = lerp(pose.armLX, lerp(casualArmLX, readyArmLX, stanceW), idleW);
        pose.armLZ = lerp(pose.armLZ, lerp(0.07, readyArmLZ, stanceW), idleW);
        pose.elbowL = lerp(pose.elbowL, lerp(-0.20, readyElbowL, stanceW), idleW);
        pose.armRX = lerp(pose.armRX, lerp(casualArmRX, readyArmRX, stanceW), idleW);
        pose.armRZ = lerp(pose.armRZ, lerp(-0.07, readyArmRZ, stanceW), idleW);
        pose.elbowR = lerp(pose.elbowR, lerp(-0.20, readyElbowR, stanceW), idleW);
    }

    if (walkW > 0.001) {
        const ph = p.walkCycle;
        const hipAmp = lerp(0.56, 0.84, runW);

        const sL = Math.sin(ph), cL = Math.cos(ph);
        const wLegLX = -sL * hipAmp;
        const swingKneeL = Math.pow(Math.max(0, cL), 0.75) * lerp(0.86, 1.30, runW);
        const stanceKneeL = Math.max(0, -cL) * lerp(0.14, 0.26, runW) + 0.08;
        const wKneeL = swingKneeL + stanceKneeL;
        const wFootL = (-Math.max(0, sL) * 0.24 - Math.max(0, cL) * 0.10) + Math.max(0, -sL) * lerp(0.30, 0.50, runW);

        const sR = -sL, cR = -cL;
        const wLegRX = -sR * hipAmp;
        const swingKneeR = Math.pow(Math.max(0, cR), 0.75) * lerp(0.86, 1.30, runW);
        const stanceKneeR = Math.max(0, -cR) * lerp(0.14, 0.26, runW) + 0.08;
        const wKneeR = swingKneeR + stanceKneeR;
        const wFootR = (-Math.max(0, sR) * 0.24 - Math.max(0, cR) * 0.10) + Math.max(0, -sR) * lerp(0.30, 0.50, runW);

        const bounce = (1 - Math.abs(cL)) * lerp(0.022, 0.045, runW) - Math.abs(cL) * lerp(0.028, 0.062, runW);
        const wPelvisY = 0.85 + bounce;
        const wPelvisX = sL * lerp(0.030, 0.016, runW);
        const wPelvisRoll = sL * lerp(0.045, 0.028, runW);
        const wPelvisYaw = sL * lerp(0.08, 0.14, runW);

        const wSpineX = lerp(0.07, 0.23, runW);
        const wSpineY = -sL * lerp(0.11, 0.20, runW);
        const wSpineZ = -wPelvisRoll * 0.65;

        const armAmp = lerp(0.46, 0.86, runW);
        const wArmLX = sL * armAmp;
        const wArmRX = sR * armAmp;
        const elbowBase = -lerp(0.26, 0.92, runW);
        const wElbowL = elbowBase - Math.max(0, -wArmLX) * lerp(0.34, 0.48, runW);
        const wElbowR = elbowBase - Math.max(0, -wArmRX) * lerp(0.34, 0.48, runW);
        const wArmLZ = 0.08 + Math.max(0, -wArmLX) * 0.09;
        const wArmRZ = -0.08 - Math.max(0, -wArmRX) * 0.09;

        pose.pelvisY = lerp(pose.pelvisY, wPelvisY, walkW);
        pose.pelvisX = lerp(pose.pelvisX, wPelvisX, walkW);
        pose.pelvisRoll = lerp(pose.pelvisRoll, wPelvisRoll, walkW);
        pose.pelvisYaw = lerp(pose.pelvisYaw, wPelvisYaw, walkW);

        pose.spineX = lerp(pose.spineX, wSpineX, walkW);
        pose.spineY = lerp(pose.spineY, wSpineY, walkW);
        pose.spineZ = lerp(pose.spineZ, wSpineZ, walkW);
        pose.headY = lerp(pose.headY, -wSpineY * 0.6, walkW);
        pose.headX = lerp(pose.headX, -wSpineX * 0.45, walkW);

        pose.legLX = lerp(pose.legLX, wLegLX, walkW);
        pose.kneeL = lerp(pose.kneeL, wKneeL, walkW);
        pose.footL = lerp(pose.footL, wFootL, walkW);
        pose.legRX = lerp(pose.legRX, wLegRX, walkW);
        pose.kneeR = lerp(pose.kneeR, wKneeR, walkW);
        pose.footR = lerp(pose.footR, wFootR, walkW);

        pose.armLX = lerp(pose.armLX, wArmLX, walkW);
        pose.armLZ = lerp(pose.armLZ, wArmLZ, walkW);
        pose.elbowL = lerp(pose.elbowL, wElbowL, walkW);
        pose.armRX = lerp(pose.armRX, wArmRX, walkW);
        pose.armRZ = lerp(pose.armRZ, wArmRZ, walkW);
        pose.elbowR = lerp(pose.elbowR, wElbowR, walkW);
    }

    if (p.reloadTimer > 0) {
        const relSin = Math.sin((1 - p.reloadTimer / p.reloadDuration) * Math.PI);
        pose.spineX += 0.10;
        pose.armRX = -0.68;
        pose.armRZ = -0.28;
        pose.elbowR = -1.78 - 0.18 * relSin;
        pose.armLX = -0.92;
        pose.armLZ = 0.42;
        pose.elbowL = -1.65 - 0.22 * relSin;
    } else if (p.bombThrowAnim) {
        const bt = clamp(p.bombThrowAnim.elapsed / p.bombThrowAnim.duration, 0, 1);
        if (bt < 0.32) {
            const e1 = bt / 0.32;
            pose.spineY += 0.38 * e1;
            pose.armRX = lerp(pose.armRX, -2.45, e1);
            pose.elbowR = lerp(pose.elbowR, -0.95, e1);
            pose.armLX = lerp(pose.armLX, -0.65, e1);
        } else if (bt < 0.62) {
            const e2 = 1 - Math.pow(1 - (bt - 0.32) / 0.30, 3);
            pose.spineY += lerp(0.38, -0.42, e2);
            pose.spineX += 0.18 * e2;
            pose.armRX = lerp(-2.45, -0.35, e2);
            pose.elbowR = lerp(-0.95, -0.15, e2);
        } else {
            const e3 = (bt - 0.62) / 0.38;
            pose.spineY += lerp(-0.42, 0, e3);
            pose.armRX = lerp(-0.35, -0.28, e3);
            pose.elbowR = lerp(-0.15, -0.55, e3);
        }
    } else if (p.weapon === 3 && !p.strike && !p.isBlocking) {
        const rec = p.gunRecoil || 0;
        const isReloading = p.reloadTimer > 0;
        const isAiming = !isReloading && (p.gunAimTimer > 0 || aimState.holdingFire || aimState.isAiming);
        if (isReloading) {
            const relT = Math.sin(state.time * 14) * 0.08;
            pose.spineY = lerp(pose.spineY, 0.10, 0.7);
            pose.spineX = lerp(pose.spineX, pose.spineX + 0.08, 0.7);
            pose.armRX = lerp(pose.armRX, -1.02 + relT, 0.85);
            pose.armRZ = lerp(pose.armRZ, 0.26, 0.85);
            pose.elbowR = lerp(pose.elbowR, -1.18, 0.85);
            pose.handRX = 0.88;
            pose.handRY = -0.38;
            pose.armLX = lerp(pose.armLX, -1.12 - relT, 0.85);
            pose.armLZ = lerp(pose.armLZ, -0.54, 0.85);
            pose.elbowL = lerp(pose.elbowL, -1.38, 0.85);
            pose.handLX = 0.72;
            pose.handLY = 0.35;
        } else if (isAiming) {
            pose.spineY = lerp(pose.spineY, 0.14, 0.85);
            pose.spineX = lerp(pose.spineX, pose.spineX + 0.06 - 0.10 * rec, 0.85);
            pose.headY = lerp(pose.headY, -0.14, 0.85);
            pose.armRX = lerp(pose.armRX, -1.46 - 0.16 * rec, 0.92);
            pose.armRZ = lerp(pose.armRZ, 0.14, 0.92);
            pose.armRZPos = lerp(pose.armRZPos, 0.05 - 0.06 * rec, 0.92);
            pose.elbowR = lerp(pose.elbowR, -0.14 - 0.18 * rec, 0.92);
            // Align wrist so barrel points horizontally forward, kicking upward on recoil
            pose.handRX = 1.48 - 0.28 * rec;
            pose.handRY = 0.06;
            pose.handRZ = -0.04;
            // Left support hand cups the pistol grip
            pose.armLX = lerp(pose.armLX, -1.24 - 0.10 * rec, 0.88);
            pose.armLZ = lerp(pose.armLZ, -0.48, 0.88);
            pose.elbowL = lerp(pose.elbowL, -0.96 - 0.10 * rec, 0.88);
            pose.handLX = 0.95;
            pose.handLY = 0.35;
        } else {
            // Tactical 45-degree low-ready carry while idle or moving
            const bob = Math.sin((p.walkCycle || 0) * 2) * 0.04;
            pose.spineY = lerp(pose.spineY, 0.08, 0.65);
            pose.armRX = lerp(pose.armRX, -0.84 + bob, 0.85);
            pose.armRZ = lerp(pose.armRZ, 0.18, 0.85);
            pose.elbowR = lerp(pose.elbowR, -0.82, 0.85);
            pose.handRX = 1.15;
            pose.handRY = 0.12;
            pose.armLX = lerp(pose.armLX, -0.78 - bob, 0.8);
            pose.armLZ = lerp(pose.armLZ, -0.42, 0.8);
            pose.elbowL = lerp(pose.elbowL, -1.12, 0.8);
            pose.handLX = 0.82;
            pose.handLY = 0.28;
        }
    } else if (p.weapon === 4 && !p.strike && !p.isBlocking) {
        if (aimState.bombAiming) {
            pose.spineY += 0.28;
            pose.armRX = lerp(pose.armRX, -2.15, 0.8);
            pose.elbowR = lerp(pose.elbowR, -1.05, 0.8);
        } else {
            pose.armRX = lerp(pose.armRX, -0.35, 0.55);
            pose.elbowR = lerp(pose.elbowR, -0.68, 0.55);
        }
    } else if (p.weapon === 2 && !p.strike && !p.isBlocking) {
        pose.armRX = lerp(pose.armRX, -0.28, 0.55);
        pose.elbowR = lerp(pose.elbowR, -0.62, 0.55);
    }

    pose.spineZ += p.turnLean;
    pose.pelvisRoll += p.turnLean * 0.55;

    if (p.isBlocking) {
        const gr = p.guardRecoil || 0;
        pose.pelvisY -= 0.055;
        pose.spineX = lerp(pose.spineX, 0.16 - gr * 0.18, 0.9);
        pose.spineY = lerp(pose.spineY, -0.18, 0.85);
        pose.headX = 0.08;
        pose.armLX = -1.12; pose.armLZ = 0.42; pose.elbowL = -1.45 - gr * 0.25; pose.armLZPos = 0.08 - gr * 0.07;
        pose.armRX = -1.08; pose.armRZ = -0.42; pose.elbowR = -1.48 - gr * 0.25; pose.armRZPos = 0.06 - gr * 0.07;
    } else if (p.dodgeTimer > 0) {
        const dProg = clamp(1 - p.dodgeTimer / 0.32, 0, 1);
        const slip = Math.sin(dProg * Math.PI);
        pose.pelvisY -= 0.16 * slip;
        pose.kneeL += 0.55 * slip;
        pose.kneeR += 0.55 * slip;
        pose.spineX += 0.52 * slip;
        pose.spineZ += 0.26 * slip;
        pose.armLX = -0.6 * slip; pose.elbowL = -1.2; pose.armLZ = 0.25;
        pose.armRX = -0.6 * slip; pose.elbowR = -1.2; pose.armRZ = -0.25;
    }

    let strikeArmLambda = 16;
    let strikeBodyLambda = 16;
    if (p.strike) {
        const st = p.strike;
        const t = st.cfg.type;
        const prog = clamp(st.elapsed / st.duration, 0, 1);
        const imp = st.impactAt;

        if (t === 'punch_light_left') {
            _applyStraightPunchPose(true, 1.0, prog, st, pose);
        } else if (t === 'punch_light_right') {
            _applyStraightPunchPose(false, 1.18, prog, st, pose);
        } else if (t === 'punch_heavy') {
            _applyStraightPunchPose(false, 1.42, prog, st, pose);
        } else if (t === 'counter') {
            _applyStraightPunchPose(false, 1.35, prog, st, pose);
        } else if (t === 'punch_hook') {
            let hookKeep = 1.0;
            if (prog < 0.22) {
                const e1 = 1 - Math.pow(1 - prog / 0.22, 2.5);
                pose.pelvisY -= 0.03 * e1;
                pose.pelvisYaw -= 0.14 * e1;
                pose.spineY = lerp(pose.spineY, -0.28 * e1, 1.0);
                pose.armLX = 0.08;
                pose.armLZ = -0.25 * e1;
                pose.elbowL = -1.96;
            } else if (prog <= 0.50) {
                const t2 = (prog - 0.22) / 0.28;
                const e2 = 1 - Math.pow(1 - t2, 3);
                pose.pelvisY -= 0.05 * e2;
                pose.pelvisZ += 0.08 * e2;
                pose.pelvisYaw += lerp(-0.14, 0.34, e2);
                pose.pelvisRoll += 0.07 * e2;
                pose.spineY = lerp(-0.28, 0.56, e2);
                pose.shoulderY += lerp(-0.14, 0.32, e2);
                pose.spineX += 0.13 * e2;
                pose.armLX = lerp(0.08, -1.46, e2);
                pose.armLZ = lerp(-0.78, 0.48, e2);
                pose.elbowL = lerp(-1.96, -1.68, e2);
                pose.armLZPos = 0.08 * e2;
                pose.handLZ = -0.35 * e2;
            } else {
                const retT = _animSmooth(0.50, 0.85, prog);
                const unwindT = _animSmooth(0.52, 0.90, prog);
                hookKeep = 1 - _animSmooth(0.85, 1.00, prog);
                pose.pelvisY -= 0.05 * (1 - unwindT);
                pose.pelvisZ += 0.08 * (1 - unwindT);
                pose.pelvisYaw += 0.34 * (1 - unwindT);
                pose.spineY = lerp(pose.spineY, 0.56 * (1 - unwindT), hookKeep);
                pose.shoulderY += 0.32 * (1 - unwindT);
                pose.spineX += 0.13 * (1 - unwindT);
                pose.armLX = lerp(pose.armLX, lerp(-1.46, 0.05, retT), hookKeep);
                pose.armLZ = lerp(pose.armLZ, lerp(0.48, 0.08, retT), hookKeep);
                pose.elbowL = lerp(pose.elbowL, lerp(-1.68, -1.92, retT), hookKeep);
            }
            pose.headY = -(pose.spineY + pose.pelvisYaw) * 0.92;
            pose.armRX = lerp(pose.armRX, -0.80, hookKeep);
            pose.armRZ = lerp(pose.armRZ, -0.34, hookKeep);
            pose.elbowR = lerp(pose.elbowR, -1.85, hookKeep);
        } else {
            const wind = _strikeBell(prog, 0.0, imp * 0.45, imp * 0.92);
            const snap = _animSmooth(imp * 0.32, imp, prog);
            const retract = _animSmooth(imp + 0.06, 1.0, prog);
            const ext = snap * (1 - retract);
            const overExt = (st.missOverextend || 0) * _strikeBell(prog, imp, (imp + 1) * 0.5, 1.0) * 0.20;
            const fullExt = ext + overExt;
            const strikeBlend = 1 - _animSmooth(0.76, 1.0, prog);

            if (t === 'kick_front') {
                const chamber = _animSmooth(0.0, imp * 0.55, prog) * (1 - retract);
                pose.pelvisY -= 0.04 * ext;
                pose.spineX = lerp(pose.spineX, -0.22 * ext, strikeBlend);
                pose.legRX = lerp(pose.legRX, -1.15 * chamber - 0.55 * ext, strikeBlend);
                pose.kneeR = lerp(pose.kneeR, 1.45 * chamber * (1 - ext) + 0.12 * ext, strikeBlend);
                pose.footR = lerp(pose.footR, -0.35 * ext, strikeBlend);
                pose.legLX = lerp(pose.legLX, 0.10, strikeBlend);
                pose.kneeL = lerp(pose.kneeL, 0.18, strikeBlend);
                pose.armLX = lerp(pose.armLX, -0.85, strikeBlend);
                pose.elbowL = lerp(pose.elbowL, -1.35, strikeBlend);
                pose.armRX = lerp(pose.armRX, -0.55 + 0.45 * ext, strikeBlend);
                pose.elbowR = lerp(pose.elbowR, -1.10, strikeBlend);
            } else if (t === 'kick_roundhouse') {
                pose.pelvisY -= 0.05 * ext;
                pose.spineY = lerp(pose.spineY, prog * Math.PI * 2, strikeBlend);
                pose.spineZ = lerp(pose.spineZ, -0.28 * ext, strikeBlend);
                pose.legRX = lerp(pose.legRX, -1.38 * ext, strikeBlend);
                pose.legRZ = lerp(pose.legRZ, 0.92 * ext, strikeBlend);
                pose.kneeR = lerp(pose.kneeR, 0.95 * wind + 0.14 * ext, strikeBlend);
                pose.armLX = lerp(pose.armLX, -0.8, strikeBlend);
                pose.elbowL = lerp(pose.elbowL, -1.2, strikeBlend);
            } else if (t === 'kick_heavy') {
                pose.pelvisY += 0.35 * ext;
                pose.spineX = lerp(pose.spineX, -0.55 * ext, strikeBlend);
                pose.legRX = lerp(pose.legRX, -1.78 * ext, strikeBlend);
                pose.legLX = lerp(pose.legLX, -1.35 * ext, strikeBlend);
                pose.kneeR = lerp(pose.kneeR, 0.18, strikeBlend);
                pose.kneeL = lerp(pose.kneeL, 0.55, strikeBlend);
                pose.armLX = lerp(pose.armLX, 0.45 * ext, strikeBlend);
                pose.armRX = lerp(pose.armRX, 0.45 * ext, strikeBlend);
            } else if (t === 'lathi_slash_1') {
                pose.pelvisYaw += (0.18 * wind - 0.32 * fullExt);
                pose.spineY = lerp(pose.spineY, 0.25 * wind - 0.48 * fullExt, strikeBlend);
                pose.armRX = lerp(pose.armRX, 0.3 * wind - 1.95 * fullExt, strikeBlend);
                pose.armRZ = lerp(pose.armRZ, 0.55 * wind - 0.65 * ext, strikeBlend);
                pose.elbowR = lerp(pose.elbowR, lerp(-1.1, -0.18, ext), strikeBlend);
            } else if (t === 'lathi_slash_2') {
                pose.pelvisYaw += (-0.18 * wind + 0.32 * fullExt);
                pose.spineY = lerp(pose.spineY, -0.25 * wind + 0.48 * fullExt, strikeBlend);
                pose.armRX = lerp(pose.armRX, -0.6 * wind - 1.75 * fullExt, strikeBlend);
                pose.armRZ = lerp(pose.armRZ, -0.65 * wind + 0.75 * ext, strikeBlend);
                pose.elbowR = lerp(pose.elbowR, lerp(-0.9, -0.20, ext), strikeBlend);
            } else if (t === 'lathi_overhead') {
                pose.spineX += (-0.25 * wind + 0.42 * fullExt);
                pose.armRX = lerp(pose.armRX, -2.55 * wind - 1.45 * fullExt, strikeBlend);
                pose.armLX = lerp(pose.armLX, -2.2 * wind - 1.25 * fullExt, strikeBlend);
                pose.elbowR = lerp(pose.elbowR, lerp(-0.85, -0.15, ext), strikeBlend);
                pose.elbowL = lerp(pose.elbowL, lerp(-0.85, -0.20, ext), strikeBlend);
            }
        }

        if (prog <= imp) {
            strikeArmLambda = prog < 0.22 ? 56 : 75;
            strikeBodyLambda = 48;
        } else if (prog <= 0.85) {
            strikeArmLambda = 24;
            strikeBodyLambda = 18;
        } else {
            strikeArmLambda = 13;
            strikeBodyLambda = 13;
        }
    }

    pose.elbowL = Math.min(-0.087, pose.elbowL);
    pose.elbowR = Math.min(-0.087, pose.elbowR);

    if (p.handRecoilL > 0.005) {
        pose.armLZPos -= 0.085 * p.handRecoilL;
        pose.elbowL = Math.min(-0.087, pose.elbowL - 0.34 * p.handRecoilL);
        pose.handLX += 0.26 * p.handRecoilL;
        pose.shoulderY -= 0.08 * p.handRecoilL;
    }
    if (p.handRecoilR > 0.005) {
        pose.armRZPos -= 0.085 * p.handRecoilR;
        pose.elbowR = Math.min(-0.087, pose.elbowR - 0.34 * p.handRecoilR);
        pose.handRX += 0.26 * p.handRecoilR;
        pose.shoulderY += 0.08 * p.handRecoilR;
    }
    if (p.bodyRecoilX > 0.005) {
        pose.spineX -= p.bodyRecoilX;
        pose.headX -= p.bodyRecoilX * 0.7;
    }

    const rig = p.rig;
    const bodyRate = p.strike ? strikeBodyLambda : 16;
    const armRate = p.strike ? strikeArmLambda : 16;

    if (rig.pelvis) {
        rig.pelvis.position.x = _animDamp(rig.pelvis.position.x, pose.pelvisX, bodyRate, dt);
        rig.pelvis.position.y = _animDamp(rig.pelvis.position.y, pose.pelvisY, bodyRate, dt);
        rig.pelvis.position.z = _animDamp(rig.pelvis.position.z, pose.pelvisZ, bodyRate, dt);
        rig.pelvis.rotation.y = _animDamp(rig.pelvis.rotation.y, pose.pelvisYaw, bodyRate, dt);
        rig.pelvis.rotation.z = _animDamp(rig.pelvis.rotation.z, pose.pelvisRoll, bodyRate, dt);
    }
    if (rig.spine) {
        rig.spine.rotation.x = _animDamp(rig.spine.rotation.x, pose.spineX, bodyRate, dt);
        rig.spine.rotation.y = _animDamp(rig.spine.rotation.y, pose.spineY, bodyRate, dt);
        rig.spine.rotation.z = _animDamp(rig.spine.rotation.z, pose.spineZ, bodyRate, dt);
    }
    if (rig.shoulders) {
        rig.shoulders.rotation.y = _animDamp(rig.shoulders.rotation.y, pose.shoulderY, bodyRate, dt);
        rig.shoulders.rotation.z = _animDamp(rig.shoulders.rotation.z, pose.shoulderZ, bodyRate, dt);
    }
    if (rig.head) {
        rig.head.rotation.x = _animDamp(rig.head.rotation.x, pose.headX, bodyRate, dt);
        rig.head.rotation.y = _animDamp(rig.head.rotation.y, pose.headY, bodyRate, dt);
        rig.head.rotation.z = _animDamp(rig.head.rotation.z, pose.headZ, bodyRate, dt);
    }
    rig.torso.rotation.set(0, 0, 0);
    rig.root.rotation.x = 0;
    rig.root.rotation.z = 0;

    rig.legL.rotation.x = _animDamp(rig.legL.rotation.x, pose.legLX, 16, dt);
    rig.legL.rotation.z = _animDamp(rig.legL.rotation.z, pose.legLZ, 16, dt);
    rig.legR.rotation.x = _animDamp(rig.legR.rotation.x, pose.legRX, 16, dt);
    rig.legR.rotation.z = _animDamp(rig.legR.rotation.z, pose.legRZ, 16, dt);
    if (rig.kneeL) rig.kneeL.rotation.x = _animDamp(rig.kneeL.rotation.x, pose.kneeL, 16, dt);
    if (rig.kneeR) rig.kneeR.rotation.x = _animDamp(rig.kneeR.rotation.x, pose.kneeR, 16, dt);
    if (rig.footL) rig.footL.rotation.x = _animDamp(rig.footL.rotation.x, pose.footL, 16, dt);
    if (rig.footR) rig.footR.rotation.x = _animDamp(rig.footR.rotation.x, pose.footR, 16, dt);

    rig.armL.rotation.x = _animDamp(rig.armL.rotation.x, pose.armLX, armRate, dt);
    rig.armL.rotation.z = _animDamp(rig.armL.rotation.z, pose.armLZ, armRate, dt);
    rig.armL.position.z = _animDamp(rig.armL.position.z, pose.armLZPos, armRate, dt);
    rig.armR.rotation.x = _animDamp(rig.armR.rotation.x, pose.armRX, armRate, dt);
    rig.armR.rotation.z = _animDamp(rig.armR.rotation.z, pose.armRZ, armRate, dt);
    rig.armR.position.z = _animDamp(rig.armR.position.z, pose.armRZPos, armRate, dt);

    if (rig.elbowL) rig.elbowL.rotation.x = _animDamp(rig.elbowL.rotation.x, pose.elbowL, armRate, dt);
    if (rig.elbowR) rig.elbowR.rotation.x = _animDamp(rig.elbowR.rotation.x, pose.elbowR, armRate, dt);
    if (rig.handL) {
        rig.handL.rotation.x = _animDamp(rig.handL.rotation.x, pose.handLX, armRate, dt);
        rig.handL.rotation.y = _animDamp(rig.handL.rotation.y, pose.handLY, armRate, dt);
        rig.handL.rotation.z = _animDamp(rig.handL.rotation.z, pose.handLZ, armRate, dt);
    }
    if (rig.handR) {
        rig.handR.rotation.x = _animDamp(rig.handR.rotation.x, pose.handRX, armRate, dt);
        rig.handR.rotation.y = _animDamp(rig.handR.rotation.y, pose.handRY, armRate, dt);
        rig.handR.rotation.z = _animDamp(rig.handR.rotation.z, pose.handRZ, armRate, dt);
    }

    sfx.setEngine(false, 0, 'cycle');
    ui.stuntPill.classList.remove('visible');
}

