import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { COSTS } from '../config/constants.js';
import { clamp, dist2D, rand } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, spawnComicPopup } from '../ui/Notifications.js';
import { spawnBurst, spawnExplodingVehicleParts, spawnVehicleEffectParticle } from '../systems/Pools.js';
import { updateWeaponUI } from '../ui/HUD.js';
import { resetHumanRigPose } from '../entities/HumanRig.js';
import { finishKabzaMission } from '../missions/KabzaMission.js';
import { engine, shockwaves, state } from '../core/State.js';

export function isSandRunActive() {
    const p = state.player;
    return !!(p && p.vehicle && p.vehicle.kind === 'tipper' && p.vehicle.sandMissionActive && (p.vehicle.sandLoad || 0) > 0);
}

export function isPaperLeakActive() {
    return !!(state.paperLeak && state.paperLeak.active);
}

let _lastMissionBlockToastAt = -9999;

export function canStartMission(showFeedback = true, throttleMs = 0) {
    if (state.stars > 0) {
        if (showFeedback) {
            const now = performance.now();
            if (throttleMs <= 0 || now - _lastMissionBlockToastAt >= throttleMs) {
                _lastMissionBlockToastAt = now;
                sfx.denied();
                const starsTxt = '★'.repeat(Math.min(5, state.stars));
                showToast(`🚨 MISSION BLOCKED (${starsTxt}) — Police are looking for you! Lose your wanted level before starting a mission.`, '#ef4444');
            }
        }
        return false;
    }
    return state.mode === 'PLAYING';
}

export function clearWantedStars() {
    state.stars = 0;
    state.heat = 0;
    state.bustedMeter = 0;
    state.pendingPoliceClear = false;
    if (ui.bustedWarnPill) ui.bustedWarnPill.classList.remove('visible');
    if (ui.policeBribePill) ui.policeBribePill.classList.remove('visible', 'insufficient');
}

export function withdrawAllPolice(duration = 12) {
    if (state.npcs) {
        for (const n of state.npcs) {
            if (n.role === 'cop' && n.state !== 'DOWN' && n.hp > 0) {
                n.state = 'DEPARTING';
                n.departTimer = duration;
                n.friendlyTimer = duration;
                n.bribed = true;
            }
        }
    }
    if (state.vehicles) {
        for (const v of state.vehicles) {
            if (v.isPolicePatrol) {
                v.friendlyTimer = Math.max(v.friendlyTimer || 0, duration);
                v.stunTimer = Math.max(v.stunTimer || 0, 2.5);
            }
        }
    }
}

export function addHeat(amount) {
    if (amount > 0 && (isSandRunActive() || isPaperLeakActive() || !!state.kabza)) return;
    if (amount > 0) {
        state.pendingPoliceClear = false;
        // Progressive heat scaling so wanted stars do not escalate too easily
        if (amount < 75) {
            const mult = state.stars === 0 ? 0.72 : (state.stars === 1 ? 0.55 : (state.stars === 2 ? 0.42 : 0.30));
            amount = Math.min(amount, 24) * mult;
        }
    }
    state.heat = clamp(state.heat + amount, 0, 100);
    const prev = state.stars;
    if (state.heat >= 90) state.stars = 4;
    else if (state.heat >= 68) state.stars = 3;
    else if (state.heat >= 40) state.stars = 2;
    else if (state.heat >= 16) state.stars = 1;
    else state.stars = 0;
    if (state.stars > state.stats.peakStars) state.stats.peakStars = state.stars;
    if (state.stars > prev) {
        sfx.whistle();
        const alerts = {
            1: '★ 1-STAR: Local Constable Alert! Bribe [E] nearby!',
            2: '★★ 2-STAR: Police Team Deployed! Bribe All 3 [E]!',
            3: "★★★ 3-STAR: Lathi Squad! Bribes Off — Reach Babu's House!",
            4: "★★★★ 4-STAR: Armed Encounter Squad! Reach Neta's House!"
        };
        if (alerts[state.stars]) showToast(alerts[state.stars], state.stars >= 3 ? '#ef4444' : '#facc15');
    }
}

export function damagePlayer(amount) {
    const p = state.player;
    if (!p || p.invuln > 0 || state.mode !== 'PLAYING') return;
    const scaled = Math.max(1, Math.round(amount * 0.45));
    p.hp = Math.max(0, p.hp - scaled);
    p.lastHurtAt = state.time || 0;
    if (!p.vehicle) p.invuln = 0.45;
    state.shake = Math.max(state.shake, 0.22);
    if (p.hp <= 0) {
        triggerRecovery('WASTED');
    }
}

let _wreckMat = null;

function triggerVehicleFinalExplosion(v) {
    const { scene } = engine;
    if (v.dead) return;
    v.dead = true;
    v.onFire = false;
    v.damageStage = 4;
    v.wreckTimer = 16.0;
    v._fxCd = 0;
    v.driver = 'PARKED';
    v.isPolicePatrol = false;
    v.vx = 0;
    v.vz = 0;
    v.vy = Math.max(v.vy || 0, 4.5);
    v.rollVel = (Math.random() < 0.5 ? 1 : -1) * 1.2;
    if (v.riderVisual) {
        if (v.riderVisual.parent) v.riderVisual.parent.remove(v.riderVisual);
        v.riderVisual = null;
    }

    // Eject and re-parent player BEFORE blackening v.body so player rig never turns black or stays attached to wreck
    const p = state.player;
    if (p && p.vehicle === v) {
        p.vehicle = null;
        p.x = v.x + 2.5;
        p.y = (v.y || 0) + 1.0;
        p.z = v.z + 2.5;
        p.vy = 6.5;
        p.vx = rand(-5, 5);
        p.vz = rand(-5, 5);
        if (p.rig && p.rig.root) {
            if (p.rig.root.parent !== scene) scene.add(p.rig.root);
            resetHumanRigPose(p.rig);
            p.rig.root.visible = true;
        }
        damagePlayer(25);
        showToast('💥 Vehicle exploded! Bail out!', '#ef4444');
    }

    if (v.body) {
        if (!_wreckMat) _wreckMat = new THREE.MeshLambertMaterial({ color: '#1f2937' });
        v.body.traverse((child) => {
            if (child.isMesh) child.material = _wreckMat;
        });
    }

    // Limit simultaneous large explosion effects to protect FPS
    const now = state.time || 0;
    if (now - (state._lastBigBoomAt || -10) > 0.25) {
        state._lastBigBoomAt = now;
        state._bigBoomBatch = 1;
    } else {
        state._bigBoomBatch = (state._bigBoomBatch || 0) + 1;
    }

    sfx.explosion();
    if (state._bigBoomBatch <= 2) {
        state.shake = Math.max(state.shake, 0.78);
        spawnExplodingVehicleParts(v, 4);
        spawnBurst(v.x, (v.y || 0) + 1.3, v.z, '#fef08a', 8, 14, 0.35);
        spawnBurst(v.x, (v.y || 0) + 1.2, v.z, '#f97316', 14, 15, 0.6);
        spawnBurst(v.x, (v.y || 0) + 1.1, v.z, '#334155', 10, 9, 0.8);
        spawnComicPopup(v.x, (v.y || 0) + 3.0, v.z, '💥 KA-BOOM!', '#f97316');

        if (shockwaves.length < 4) {
            const swMesh = new THREE.Mesh(
                new THREE.SphereGeometry(1.0, 10, 8),
                new THREE.MeshBasicMaterial({ color: '#ff7a18', transparent: true, opacity: 0.75, depthWrite: false })
            );
            swMesh.position.set(v.x, (v.y || 0) + 0.7, v.z);
            scene.add(swMesh);
            shockwaves.push({ mesh: swMesh, age: 0, maxAge: 0.4, maxRadius: 11.5 });
        }
    } else {
        spawnExplodingVehicleParts(v, 3);
        spawnBurst(v.x, (v.y || 0) + 1.1, v.z, '#f97316', 6, 10, 0.45);
    }
}

export function damageVehicle(v, amount, fromBomb = false) {
    if (!v || v.dead) return;
    if (fromBomb) {
        v.bombHits = (v.bombHits || 0) + 1;
        if (!v.onFire && v.bombHits === 1) {
            // First bomb hit: ignite vehicle (fire + smoke) while keeping model & colors 100% intact
            v.onFire = true;
            v.damageStage = 3;
            v._fxCd = 0;
            v.hp = Math.max(1, Math.min(v.hp, Math.floor((v.maxHp || 100) * 0.45)));
            for (let fi = 0; fi < 3; fi++) {
                spawnVehicleEffectParticle(
                    v.x + Math.sin(v.yaw) * (v.spec.halfL * 0.45) + rand(-0.4, 0.4),
                    (v.y || 0) + (v.spec.seatY || 1.0) * 0.9,
                    v.z + Math.cos(v.yaw) * (v.spec.halfL * 0.45) + rand(-0.4, 0.4),
                    fi < 2 ? 'flame' : 'smoke'
                );
            }
            spawnComicPopup(v.x, (v.y || 0) + 2.2, v.z, '🔥 ON FIRE!', '#f97316');
            return;
        }
        // Second bomb hit on already-burning vehicle: immediate breakup explosion
        v.hp = 0;
        triggerVehicleFinalExplosion(v);
        return;
    }

    v.hp = Math.max(0, v.hp - amount);
    const ratio = v.maxHp > 0 ? v.hp / v.maxHp : 0;
    const prevStage = v.damageStage || 0;
    if (v.hp <= 0) {
        triggerVehicleFinalExplosion(v);
    } else if (ratio <= 0.25) {
        v.onFire = true;
        v.damageStage = 3;
        if (prevStage < 3) {
            spawnComicPopup(v.x, (v.y || 0) + 2.2, v.z, '🔥 ON FIRE!', '#f97316');
        }
    } else if (ratio <= 0.48) {
        v.damageStage = 2;
    } else if (ratio <= 0.75) {
        v.damageStage = 1;
    }
}

export function knockBarricade(b, vx, vz, vy = 8) {
    if (!b) return;
    b.knocked = true;
    b.settled = false;
    b.vx = vx;
    b.vy = vy;
    b.vz = vz;
    b.rx = rand(-6, 6);
    b.rz = rand(-6, 6);
}

export function triggerRecovery(type) {
    if (state.mode !== 'PLAYING') return;
    if (state.kabza) {
        finishKabzaMission(false, type === 'BUSTED'
            ? 'Police arrested you mid-kabza! Plot lost!'
            : 'You got knocked out before the kabza was completed!');
    }
    const { scene } = engine;
    state.mode = 'RECOVERING';
    try {
        sfx.setEngine(false, 0, 'cycle');

        const isBusted = type === 'BUSTED';
        const fee = Math.min(state.cash, isBusted ? COSTS.BAIL : COSTS.HOSPITAL);
        state.cash = Math.max(0, state.cash - fee);
        state.heat = 0;
        state.stars = 0;
        state.bustedMeter = 0;
        if (isBusted) state.stats.timesBusted = (state.stats.timesBusted || 0) + 1;
        else state.stats.timesWasted = (state.stats.timesWasted || 0) + 1;

        if (ui.bustedWarnPill) ui.bustedWarnPill.classList.remove('visible');
        if (ui.recoveryTitle) ui.recoveryTitle.textContent = isBusted ? 'JUDICIAL CUSTODY!' : 'CRITICAL CONDITION!';
        if (ui.recoverySub) ui.recoverySub.textContent = isBusted
            ? `VIP Lawyer Arranged Bail: -₹${fee.toLocaleString()} Deducted`
            : `VIP Nursing Home Revived You: -₹${fee.toLocaleString()} Deducted`;

        const banner = ui.recoveryBanner || ui.recoveryModal;
        if (banner) banner.classList.add('visible');

        sfx.wasted();
    } catch (err) {
        console.error('Error starting recovery overlay:', err);
    }

    const isBustedFlag = type === 'BUSTED';
    setTimeout(() => {
        try {
            const banner = ui.recoveryBanner || ui.recoveryModal;
            if (banner) banner.classList.remove('visible');
            const p = state.player;
            if (p) {
                if (p.aircraft) {
                    p.aircraft = null;
                }
                if (p.vehicle) {
                    scene.remove(p.vehicle.root);
                    const idx = state.vehicles.indexOf(p.vehicle);
                    if (idx !== -1) state.vehicles.splice(idx, 1);
                    p.vehicle = null;
                }
                if (p.rig && p.rig.root) {
                    if (p.rig.root.parent !== scene) scene.add(p.rig.root);
                    p.rig.root.visible = true;
                    resetHumanRigPose(p.rig);
                }
                p.hp = p.maxHp;
                p._trainHitKill = false;
                p._trainHitTimer = 0;
                p.x = 0; p.z = 24; p.y = 0;
                p.vx = 0; p.vy = 0; p.vz = 0;
                p.yaw = Math.PI;
                if (p.rig && p.rig.root) p.rig.root.rotation.set(0, p.yaw, 0);
                p.invuln = 3.0;
                p.attackCd = 0;
                p.attackAnim = 0;
                p.shootCd = 0;
                p.bombCd = 0;
                p.bribeCd = 0;
                p.flareCd = 0;
                p.strike = null;
                p.locoBlend = 0;
                p.combatStanceTimer = 0;
                p.bufferedAttack = null;
                p.bufferTimer = 0;
                p.handRecoilL = 0; p.handRecoilR = 0;
                p.bodyRecoilX = 0; p.bodyRecoilY = 0; p.guardRecoil = 0;
                p.isBlocking = false;
                p.dodgeTimer = 0;
                p.parryTimer = 0;
                p.counterReadyTimer = 0;
            }
            if (state.npcs) {
                for (let ni = state.npcs.length - 1; ni >= 0; ni--) {
                    const n = state.npcs[ni];
                    if (n.hp <= 0 || n.state === 'DOWN') {
                        if (n.hp <= 0) {
                            if (n.rig && n.rig.root) scene.remove(n.rig.root);
                            state.npcs.splice(ni, 1);
                        }
                        continue;
                    }
                    if (n.role === 'cop') {
                        n.state = 'IDLE';
                        n.friendlyTimer = 8.0;
                        n.attackCd = 2.5;
                    }
                }
            }
            showToast(isBustedFlag ? 'Released from Police Station' : 'Discharged from Hospital', '#fde047');
        } catch (e) {
            console.error('Error during recovery respawn:', e);
        } finally {
            state.mode = 'PLAYING';
            updateWeaponUI();
        }
    }, 2600);
}

