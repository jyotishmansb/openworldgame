import { COSTS } from '../config/constants.js';
import { clamp, rand } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast } from '../ui/Notifications.js';
import { updateWeaponUI } from '../ui/HUD.js';
import { resetHumanRigPose } from '../entities/HumanRig.js';
import { finishKabzaMission } from '../missions/KabzaMission.js';
import { engine, state } from '../core/State.js';

export function isSandRunActive() {
    const p = state.player;
    return !!(p && p.vehicle && p.vehicle.kind === 'tipper' && (p.vehicle.sandLoad || 0) > 0);
}

export function isPaperLeakActive() {
    return !!(state.paperLeak && state.paperLeak.active);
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
    if (amount > 0 && (isSandRunActive() || isPaperLeakActive())) return;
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

export function damageVehicle(v, amount) {
    if (!v) return;
    v.hp = Math.max(0, v.hp - amount);
}

export function knockBarricade(b, vx, vz, vy = 8) {
    if (!b || b.knocked) return;
    b.knocked = true;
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
                p.x = 0; p.z = 24; p.y = 0;
                p.vx = 0; p.vy = 0; p.vz = 0;
                p.yaw = Math.PI;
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

