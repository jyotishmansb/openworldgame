import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { CDS, COMBOS } from '../config/constants.js';
import { clamp, dist2D, rand, normAngle, lerpAngle } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { showToast, spawnComicPopup } from '../ui/Notifications.js';
import { updateWeaponUI } from '../ui/HUD.js';
import { acquireBulletMesh, spawnBurst } from '../systems/Pools.js';
import { sampleFlyoverSurface } from '../systems/Collision.js';
import { addHeat, isPaperLeakActive, knockBarricade } from '../police/WantedSystem.js';
import { hitNpc, alertNpcsToGunfire } from '../npc/NPCBehavior.js';
import { triggerHornOrBell } from './PlayerActions.js';
import { hitHaftaShopAt } from '../missions/HaftaVasuli.js';
import { MEDIA_INCIDENT_WEIGHTS, reportMediaIncident } from '../missions/PaperLeakMission.js';
import { engine, keys, aimRaycaster, aimPlane, aimHitVec, mouseNdc, aimState, state } from '../core/State.js';

export function selectWeapon(slot) {
    const p = state.player;
    if (!p) return;
    p.weapon = slot;
    aimState.holdingFire = false;
    aimState.holdingBomb = false;
    aimState.bombAiming = false;
    if (p.rig) {
        p.rig.lathiMesh.visible = (slot === 2 && !p.vehicle);
        p.rig.gunMesh.visible = (slot === 3 && !p.vehicle);
        p.rig.bombMesh.visible = (slot === 4 && !p.vehicle);
    }
    const names = [
        '',
        '✊ Bare Fists (Fast Combo)',
        '🏏 Bamboo Lathi (Heavy Knockback)',
        `🔫 Desi Katta (${p.ammoGun} rds) - Drive-by Ready`,
        `💣 Desi Petrol Bomb (${p.ammoBomb} bombs) - High Blast`
    ];
    showToast(names[slot], '#fde047');
    updateWeaponUI();
}

export function performAttack() {
    if (state.mode !== 'PLAYING') return;
    const p = state.player;
    if (!p) return;

    if (p.vehicle) {
        if (p.weapon === 3) {
            performGunAttack();
        } else if (p.weapon === 4) {
            performBombAttack();
        } else {
            triggerHornOrBell();
        }
        return;
    }

    if (p.weapon === 1 || p.weapon === 2) {
        performMeleeAttack();
    } else if (p.weapon === 3) {
        performGunAttack();
    } else if (p.weapon === 4) {
        performBombAttack();
    }
}

export function findSoftCombatTarget(p, maxDist) {
    let best = null;
    let bestScore = Infinity;
    for (const n of state.npcs) {
        if (n.state === 'DOWN' && n.ragdollPhase !== 'STAGGER') continue;
        const dx = n.x - p.x, dz = n.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > maxDist || d < 0.05) continue;
        const ang = Math.atan2(dx, dz);
        const diff = Math.abs(normAngle(ang - p.yaw));
        if (diff > 1.45 && d > 2.2) continue;
        const hostileBonus = n.state === 'FIGHT' ? -1.4 : 0;
        const score = d + diff * 1.1 + hostileBonus;
        if (score < bestScore) {
            bestScore = score;
            best = n;
        }
    }
    return best;
}

export function resolveCombatStrikeHit(strike) {
    const p = state.player;
    if (!p || !strike || strike.hitFired) return;
    strike.hitFired = true;

    const cfg = strike.cfg;
    const hitX = p.x + Math.sin(p.yaw) * (cfg.reach * 0.56);
    const hitZ = p.z + Math.cos(p.yaw) * (cfg.reach * 0.56);

    let landed = false;
    let blockedOnly = false;

    for (const n of state.npcs) {
        if (n.state === 'DOWN' && n.ragdollPhase !== 'STAGGER') continue;
        if (dist2D(hitX, hitZ, n.x, n.z) < cfg.reach * 0.78) {
            const wasBlocking = n.isBlocking;
            const kbx = Math.sin(p.yaw) * cfg.kb;
            const kbz = Math.cos(p.yaw) * cfg.kb;
            const isHeavy = cfg.type === 'punch_heavy' || cfg.type === 'kick_heavy' || cfg.type === 'kick_roundhouse' || cfg.type === 'counter' || cfg.type === 'lathi_overhead';
            hitNpc(n, cfg.dmg, kbx, kbz, isHeavy, cfg.type);
            landed = true;
            if (wasBlocking && !isHeavy) blockedOnly = true;
        }
    }

    for (const b of state.barricades) {
        if (!b.knocked && dist2D(hitX, hitZ, b.x, b.z) < cfg.reach + 1.8) {
            knockBarricade(b, Math.sin(p.yaw) * 14, Math.cos(p.yaw) * 14, 8);
            landed = true;
        }
    }

    for (const v of state.vendors) {
        if (v.knockedTimer <= 0 && dist2D(hitX, hitZ, v.x, v.z) < cfg.reach + 1.4) {
            v.knockedTimer = 10;
            spawnBurst(v.x, 1.5, v.z, '#f97316', 12, 9, 0.55);
            spawnComicPopup(v.x, 2.8, v.z, 'CART FLIPPED!', '#fb923c');
            addHeat(8);
            landed = true;
        }
    }

    const isHeavyStrike = cfg.type.includes('heavy') || cfg.type === 'counter' || cfg.type === 'kick_roundhouse' || cfg.type === 'lathi_overhead';
    if (hitHaftaShopAt(hitX, hitZ, cfg.reach, cfg.dmg, isHeavyStrike, p.yaw)) {
        landed = true;
    }
    const isLeftHand = cfg.type === 'punch_light_left' || cfg.type === 'punch_hook';

    if (landed) {
        strike.connected = true;
        if (isLeftHand) p.handRecoilL = Math.max(p.handRecoilL, blockedOnly ? 1.15 : 0.85);
        else p.handRecoilR = Math.max(p.handRecoilR, blockedOnly ? 1.15 : 0.85);
        p.bodyRecoilX = Math.max(p.bodyRecoilX, isHeavyStrike ? 0.24 : 0.14);
        p.hitstopTimer = isHeavyStrike ? 0.036 : 0.018;

        spawnBurst(hitX, p.y + 1.4, hitZ, blockedOnly ? '#94a3b8' : '#fef08a', isHeavyStrike ? 8 : 5, 6, 0.18);
        sfx.hit(cfg.type.includes('lathi') || isHeavyStrike);
        state.shake = Math.max(state.shake, isHeavyStrike ? 0.36 : 0.18);
        spawnComicPopup(hitX, 2.7, hitZ, cfg.shout, cfg.type === 'counter' ? '#facc15' : (isHeavyStrike ? '#ef4444' : '#fde047'));
    } else {
        strike.missOverextend = isHeavyStrike ? 1.0 : 0.55;
    }
}

export function executeCombatStrike(cfg) {
    const p = state.player;
    if (!p || p.vehicle) return;

    if (p.strike && !p.strike.hitFired) {
        resolveCombatStrikeHit(p.strike);
    }

    p.attackCd = cfg.cd;
    p.attackAnim = cfg.animTime;
    p.attackDuration = cfg.animTime;
    p.attackType = cfg.type;
    p.isBlocking = false;
    p.combatStanceTimer = 2.6;

    const targetNpc = findSoftCombatTarget(p, cfg.reach + 1.8);
    const targetYaw = targetNpc ? Math.atan2(targetNpc.x - p.x, targetNpc.z - p.z) : null;

    p.strike = {
        cfg,
        elapsed: 0,
        duration: cfg.animTime,
        impactAt: cfg.impactAt || 0.36,
        hitFired: false,
        connected: false,
        missOverextend: 0,
        lungeApplied: 0,
        targetYaw
    };

    sfx.swing(cfg.type.includes('lathi') || cfg.type === 'punch_heavy' || cfg.type === 'kick_heavy');
}

export function performPunchAttack() {
    if (state.mode !== 'PLAYING') return;
    const p = state.player;
    if (!p || p.vehicle) return;
    p.isBlocking = false;
    if (p.attackCd > 0) {
        p.bufferedAttack = 'punch';
        p.bufferTimer = 0.18;
        return;
    }
    p.bufferedAttack = null;

    if (p.counterReadyTimer > 0) {
        p.counterReadyTimer = 0;
        executeCombatStrike(COMBOS.COUNTER_STRIKE);
        return;
    }

    if (p.weapon === 2) {
        if (p.comboTimer > 0) {
            p.comboCount = (p.comboCount + 1) % 3;
        } else {
            p.comboCount = 0;
        }
        p.comboTimer = 0.85;
        const lathiStrikes = [COMBOS.LATHI_1, COMBOS.LATHI_2, COMBOS.LATHI_3];
        executeCombatStrike(lathiStrikes[p.comboCount]);
        return;
    }

    if (p.comboTimer > 0) {
        p.comboCount = (p.comboCount + 1) % 4;
    } else {
        p.comboFlip = -(p.comboFlip || -1);
        p.comboCount = p.comboFlip > 0 ? 0 : 1;
    }
    p.comboTimer = 0.95;
    const punches = [COMBOS.PUNCH_1, COMBOS.PUNCH_2, COMBOS.PUNCH_3, COMBOS.PUNCH_4];
    executeCombatStrike(punches[p.comboCount]);
}

export function performKickAttack() {
    if (state.mode !== 'PLAYING') return;
    const p = state.player;
    if (!p || p.vehicle) return;
    if (p.attackCd > 0) {
        p.bufferedAttack = 'kick';
        p.bufferTimer = 0.18;
        return;
    }
    p.bufferedAttack = null;

    if (p.counterReadyTimer > 0) {
        p.counterReadyTimer = 0;
        executeCombatStrike(COMBOS.COUNTER_STRIKE);
        return;
    }

    const isSprinting = (keys['ShiftLeft'] || keys['ShiftRight']);
    let kickCfg;

    if (isSprinting || p.comboCount === 3) {
        kickCfg = COMBOS.KICK_HEAVY;
        p.comboCount = 0;
        p.comboTimer = 0;
    } else {
        kickCfg = COMBOS.KICK_FRONT;
        p.comboCount = 1;
        p.comboTimer = 0.75;
    }

    executeCombatStrike(kickCfg);
}

export function performBlockStart() {
    // Guard mechanic removed
}

export function performBlockEnd() {
    const p = state.player;
    if (!p) return;
    p.isBlocking = false;
}

export function performDodge() {
    const p = state.player;
    if (!p || p.vehicle || p.dodgeTimer > 0) return;

    p.dodgeTimer = 0.32;
    p.invuln = 0.32;
    p.isBlocking = false;
    sfx.swing(false);

    const spd = Math.hypot(p.vx, p.vz);
    if (spd > 0.5) {
        p.vx = (p.vx / spd) * 15;
        p.vz = (p.vz / spd) * 15;
    } else {
        p.vx = -Math.sin(p.yaw) * 12;
        p.vz = -Math.cos(p.yaw) * 12;
    }
    spawnComicPopup(p.x, 2.2, p.z, '💨 DODGE!', '#38bdf8');
}

export function performMeleeAttack() {
    performPunchAttack();
}

export function startReload() {
    const p = state.player;
    if (!p || p.vehicle || p.reloadTimer > 0) return;
    if (p.magAmmo >= p.magSize) return;
    if (p.ammoGun <= 0) {
        showToast('Out of Ammo! Beat goons or visit garages to loot ammo!', '#f87171');
        return;
    }
    p.reloadTimer = p.reloadDuration;
    sfx.reloadClick();
    spawnComicPopup(p.x, p.y + 2.4, p.z, '🔄 RELOADING!', '#38bdf8');
    updateWeaponUI();
}

export function spawnBrassShell(x, y, z, yaw) {
    const { scene, mats } = engine;
    if (state.particles.length > 160) {
        const old = state.particles.shift();
        scene.remove(old.mesh);
    }
    const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.09, 6),
        mats.gold
    );
    m.position.set(x, y, z);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
    scene.add(m);
    state.particles.push({
        mesh: m,
        vx: rightX * rand(2.2, 4.0) - Math.sin(yaw) * rand(0.4, 1.2),
        vy: rand(2.8, 4.4),
        vz: rightZ * rand(2.2, 4.0) - Math.cos(yaw) * rand(0.4, 1.2),
        life: 0.75,
        maxLife: 0.75,
        isShell: true
    });
}

export function performGunAttack() {
    if (state.mode !== 'PLAYING') return;
    const p = state.player;
    if (!p || (p.shootCd || 0) > 0 || p.reloadTimer > 0) return;
    p.isBlocking = false;
    if (p.magAmmo <= 0) {
        if (p.ammoGun > 0) {
            startReload();
        } else {
            showToast('Out of Ammo! Beat goons or visit garages to loot ammo!', '#f87171');
            sfx.bulletRicochet();
        }
        return;
    }

    p.magAmmo--;
    p.shootCd = CDS.SHOOT;
    p.gunAimTimer = 1.25;
    p.gunRecoil = 1.0;
    sfx.gunshot();
    state.shake = Math.max(state.shake, 0.24);
    updateWeaponUI();

    const isDriving = !!p.vehicle;
    const isPointerLocked = !!(engine.renderer && document.pointerLockElement === engine.renderer.domElement);
    if (!isDriving) {
        if (aimState.isAiming || isPointerLocked) {
            const cam = engine.camera;
            if (cam) {
                p.yaw = Math.atan2(p.x - cam.position.x, p.z - cam.position.z);
            }
        } else {
            const targetNpc = findSoftCombatTarget(p, 36);
            if (targetNpc && Math.hypot(p.vx, p.vz) < 3.0) {
                p.yaw = lerpAngle(p.yaw, Math.atan2(targetNpc.x - p.x, targetNpc.z - p.z), 0.72);
            }
        }
    }

    let fX, fY, fZ;
    if (!isDriving && p.rig && p.rig.gunMuzzle && p.rig.gunMesh && p.rig.gunMesh.visible) {
        p.rig.root.updateMatrixWorld(true);
        const mp = new THREE.Vector3();
        p.rig.gunMuzzle.getWorldPosition(mp);
        fX = mp.x; fY = mp.y; fZ = mp.z;
    } else {
        const ox = isDriving ? p.vehicle.x : p.x;
        const oy = (isDriving ? p.vehicle.y : p.y) + 1.48;
        const oz = isDriving ? p.vehicle.z : p.z;
        const y0 = isDriving ? p.vehicle.yaw : p.yaw;
        fX = ox + Math.sin(y0) * 1.45;
        fY = oy;
        fZ = oz + Math.cos(y0) * 1.45;
    }

    let shootYaw = isDriving ? ((p.vehicle.kind === 'tipper' && aimState.hasHit) ? Math.atan2(aimState.worldX - fX, aimState.worldZ - fZ) : p.vehicle.yaw) : p.yaw;
    const moveSpd = isDriving ? Math.hypot(p.vehicle.vx, p.vehicle.vz) : Math.hypot(p.vx, p.vz);
    const spread = clamp(moveSpd / 18, 0, 1) * 0.045;
    shootYaw += (Math.random() - 0.5) * 2 * spread;

    const baseVx = isDriving ? p.vehicle.vx : p.vx;
    const baseVz = isDriving ? p.vehicle.vz : p.vz;

    if (engine.muzzleFlashMesh) {
        engine.muzzleFlashMesh.position.set(fX, fY, fZ);
        engine.muzzleFlashMesh.scale.setScalar(rand(0.85, 1.35));
        engine.muzzleFlashMesh.visible = true;
    }
    engine.muzzleFlashTimer = 0.055;
    spawnBurst(fX, fY, fZ, '#fef08a', 7, 10, 0.14);
    spawnBurst(fX, fY + 0.05, fZ, '#cbd5e1', 3, 4, 0.24);
    if (!isDriving) spawnBrassShell(fX, fY, fZ, shootYaw);

    const bMesh = acquireBulletMesh();
    bMesh.scale.set(1, 1, 2.4);
    bMesh.position.set(fX, fY, fZ);
    bMesh.rotation.y = shootYaw;

    const speed = 158;
    state.bullets.push({
        mesh: bMesh,
        x: fX, y: fY, z: fZ,
        vx: Math.sin(shootYaw) * speed + baseVx * 0.15,
        vy: 0,
        vz: Math.cos(shootYaw) * speed + baseVz * 0.15,
        life: 0.45,
        isCop: false
    });

    if (isPaperLeakActive()) {
        reportMediaIncident('SHOOTING', fX, fZ, MEDIA_INCIDENT_WEIGHTS.SHOOTING, 'Public gunfire drew media attention!');
    }
    alertNpcsToGunfire(fX, fZ, 78);
    for (const n of state.npcs) {
        if (n.role === 'cop' && n.state !== 'DOWN' && dist2D(fX, fZ, n.x, n.z) < 42) {
            addHeat(5);
            break;
        }
    }

    if (isDriving) {
        spawnComicPopup(fX, fY + 1.2, fZ, '🚗💥 DRIVE-BY!', '#fde047');
    }
    if (p.magAmmo <= 0 && p.ammoGun > 0) {
        setTimeout(() => { if (state.mode === 'PLAYING' && state.player && state.player.magAmmo === 0) startReload(); }, 120);
    }
}

export function computeParabolicBombParams(ox, oy, oz, tx, ty, tz) {
    const dx = tx - ox, dz = tz - oz;
    const dist = Math.hypot(dx, dz);
    const clampedDist = clamp(dist, 1.5, 26.0);
    const scale = dist > 0.001 ? clampedDist / dist : 0;
    const targetX = dist > 0.001 ? ox + dx * scale : ox + Math.sin(state.player ? state.player.yaw : 0) * 10;
    const targetZ = dist > 0.001 ? oz + dz * scale : oz + Math.cos(state.player ? state.player.yaw : 0) * 10;
    const surf = sampleFlyoverSurface(targetX, targetZ, ty + 1.0);
    const targetY = surf.h;
    const g = 24.0;
    const flightT = clamp(0.42 + clampedDist / 26.0, 0.48, 1.12);
    const vx = (targetX - ox) / flightT;
    const vz = (targetZ - oz) / flightT;
    const vy = (targetY + 0.25 - oy + 0.5 * g * flightT * flightT) / flightT;
    return { targetX, targetY, targetZ, vx, vy, vz, flightT, g };
}

export function spawnBombProjectile(ox, oy, oz, targetX, targetY, targetZ) {
    const { geos, scene } = engine;
    const params = computeParabolicBombParams(ox, oy, oz, targetX, targetY, targetZ);
    const bMesh = new THREE.Mesh(geos.bomb, new THREE.MeshStandardMaterial({
        color: '#dc2626', emissive: '#ff6600', emissiveIntensity: 0.9, roughness: 0.35
    }));
    bMesh.position.set(ox, oy, oz);
    scene.add(bMesh);

    state.bombs.push({
        mesh: bMesh,
        x: ox, y: oy, z: oz,
        vx: params.vx,
        vy: params.vy,
        vz: params.vz,
        fuse: 2.2,
        beepTimer: 0.35,
        bounced: 0
    });
    showToast('💣 Bomb Thrown!', '#fb923c');
}

export function performBombAttack() {
    if (state.mode !== 'PLAYING') return;
    const p = state.player;
    if (!p || (p.bombCd || 0) > 0 || p.bombThrowAnim) return;
    p.isBlocking = false;
    if (p.ammoBomb <= 0) {
        showToast('Out of Bombs! Beat syndicate goons to loot more!', '#f87171');
        return;
    }

    p.ammoBomb--;
    p.bombCd = CDS.BOMB;
    sfx.swing(true);
    updateWeaponUI();

    const isDriving = !!p.vehicle;
    if (isDriving) {
        const ox = p.vehicle.x, oy = p.vehicle.y + 1.8, oz = p.vehicle.z;
        const tx = (p.vehicle.kind === 'tipper' && aimState.hasHit) ? aimState.worldX : ox + Math.sin(p.vehicle.yaw) * 14;
        const tz = (p.vehicle.kind === 'tipper' && aimState.hasHit) ? aimState.worldZ : oz + Math.cos(p.vehicle.yaw) * 14;
        spawnBombProjectile(ox, oy, oz, tx, p.vehicle.y, tz);
        return;
    }

    const targetNpc = findSoftCombatTarget(p, 24);
    if (targetNpc && Math.hypot(p.vx, p.vz) < 3.0) {
        p.yaw = lerpAngle(p.yaw, Math.atan2(targetNpc.x - p.x, targetNpc.z - p.z), 0.72);
    }
    const tx = p.x + Math.sin(p.yaw) * 12;
    const tz = p.z + Math.cos(p.yaw) * 12;
    p.bombThrowAnim = {
        elapsed: 0,
        duration: 0.44,
        released: false,
        targetX: tx,
        targetY: p.y,
        targetZ: tz
    };
}

export function updateMouseAimAndVisuals(dt) {
    const p = state.player;
    const {
        camera, aimReticleGroup, aimReticleRing, aimReticleDot,
        aimLaserLine, bombArcLine, bombLandingRing, muzzleFlashMesh
    } = engine;
    if (!p || !camera || !aimReticleGroup) return;

    const isTipperDriveBy = !!(p.vehicle && p.vehicle.kind === 'tipper' && (p.weapon === 3 || p.weapon === 4));
    if (isTipperDriveBy) {
        aimRaycaster.setFromCamera(mouseNdc, camera);
        if (aimRaycaster.ray.intersectPlane(aimPlane, aimHitVec)) {
            aimState.hasHit = true;
            aimState.worldX = aimHitVec.x;
            aimState.worldY = aimHitVec.y;
            aimState.worldZ = aimHitVec.z;
            aimState.yaw = Math.atan2(aimHitVec.x - p.vehicle.x, aimHitVec.z - p.vehicle.z);
        }
    } else {
        aimState.hasHit = false;
    }

    if (engine.muzzleFlashTimer > 0) {
        engine.muzzleFlashTimer -= dt;
        if (engine.muzzleFlashTimer <= 0) {
            if (muzzleFlashMesh) muzzleFlashMesh.visible = false;
        }
    }

    aimReticleGroup.visible = isTipperDriveBy && aimState.hasHit;
    if (aimReticleGroup.visible) {
        aimReticleGroup.position.set(aimState.worldX, p.vehicle.y + 0.14, aimState.worldZ);
        aimReticleGroup.scale.setScalar(1 + Math.sin(state.time * 10) * 0.08);
        const rCol = p.weapon === 4 ? '#fb923c' : '#facc15';
        aimReticleRing.material.color.set(rCol);
        aimReticleDot.material.color.set(rCol);
    }
    const onFoot = false;
    const showReticle = false;
    if (showReticle) {
        const surf = sampleFlyoverSurface(aimState.worldX, aimState.worldZ, p.y + 1.0);
        aimReticleGroup.position.set(aimState.worldX, surf.h + 0.08, aimState.worldZ);
        const pulse = 1 + Math.sin(state.time * 10) * 0.08;
        aimReticleGroup.scale.setScalar(pulse);
        const col = (p.weapon === 4 || aimState.bombAiming) ? '#fb923c' : '#facc15';
        aimReticleRing.material.color.set(col);
        aimReticleDot.material.color.set(col);
    }

    if (aimLaserLine) {
        const showLaser = onFoot && aimState.hasHit && p.weapon === 3 && p.reloadTimer <= 0 && p.rig && p.rig.gunMuzzle;
        aimLaserLine.visible = showLaser;
        if (showLaser) {
            const mp = new THREE.Vector3();
            p.rig.gunMuzzle.getWorldPosition(mp);
            const posAttr = aimLaserLine.geometry.attributes.position;
            posAttr.setXYZ(0, mp.x, mp.y, mp.z);
            posAttr.setXYZ(1, aimState.worldX, mp.y, aimState.worldZ);
            posAttr.needsUpdate = true;
        }
    }

    if (bombArcLine && bombLandingRing) {
        const showArc = onFoot && aimState.hasHit && aimState.bombAiming && p.ammoBomb > 0;
        bombArcLine.visible = showArc;
        bombLandingRing.visible = showArc;
        if (showArc) {
            const ox = p.x + Math.sin(p.yaw) * 0.55;
            const oy = p.y + 1.65;
            const oz = p.z + Math.cos(p.yaw) * 0.55;
            const params = computeParabolicBombParams(ox, oy, oz, aimState.worldX, p.y, aimState.worldZ);
            const posAttr = bombArcLine.geometry.attributes.position;
            for (let i = 0; i <= 20; i++) {
                const t = (i / 20) * params.flightT;
                const px = ox + params.vx * t;
                const py = oy + params.vy * t - 0.5 * params.g * t * t;
                const pz = oz + params.vz * t;
                posAttr.setXYZ(i, px, Math.max(0.06, py), pz);
            }
            posAttr.needsUpdate = true;
            bombLandingRing.position.set(params.targetX, params.targetY + 0.08, params.targetZ);
            bombLandingRing.scale.setScalar(1 + Math.sin(state.time * 12) * 0.1);
        }
    }
}

