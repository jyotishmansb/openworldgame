import { RANKS, COSTS, CDS } from '../config/constants.js';
import { dist2D } from '../utils/Math.js';
import { ui } from './DOM.js';
import { showToast } from './Notifications.js';
import { renderRadar, clearCustomWaypoint } from './Map.js';
import { engine, state } from '../core/State.js';

let _lastWeaponKey = '';
let _lastCash = -1;
let _lastHpPct = -1;
let _lastRadarTime = 0;

export function updateWeaponUI() {
    const p = state.player;
    if (!p || !ui.btnWeaponLbl) return;
    const key = `${p.weapon}|${p.vehicle ? 1 : 0}|${p.magAmmo}|${p.ammoGun}|${p.ammoBomb}|${p.reloadTimer > 0 ? 1 : 0}`;
    if (key === _lastWeaponKey) return;
    _lastWeaponKey = key;
    if (p.weapon === 1) {
        if (ui.btnAttackLbl) ui.btnAttackLbl.textContent = '✊ Punch';
        if (ui.btnAttackSub) ui.btnAttackSub.textContent = p.vehicle ? 'Honk / Ram' : 'Fast Combo';
        ui.btnWeaponLbl.textContent = '✊ Fists';
        if (ui.btnWeaponSub) ui.btnWeaponSub.textContent = 'Melee';
    } else if (p.weapon === 2) {
        if (ui.btnAttackLbl) ui.btnAttackLbl.textContent = '🏏 Whack';
        if (ui.btnAttackSub) ui.btnAttackSub.textContent = p.vehicle ? 'Honk / Ram' : 'Heavy Knockback';
        ui.btnWeaponLbl.textContent = '🏏 Lathi';
        if (ui.btnWeaponSub) ui.btnWeaponSub.textContent = 'Heavy Melee';
    } else if (p.weapon === 3) {
        if (ui.btnAttackLbl) ui.btnAttackLbl.textContent = p.reloadTimer > 0 ? '🔄 Reload' : '🔫 Shoot';
        if (ui.btnAttackSub) ui.btnAttackSub.textContent = p.reloadTimer > 0 ? 'Reloading...' : `${p.magAmmo}/${p.ammoGun} [R]`;
        ui.btnWeaponLbl.textContent = p.reloadTimer > 0 ? '🔄 Gun(Reload)' : '🔫 Gun';
        if (ui.btnWeaponSub) ui.btnWeaponSub.textContent = p.reloadTimer > 0 ? 'Reloading...' : `Ammo ${p.magAmmo}/${p.ammoGun} [R]`;
    } else if (p.weapon === 4) {
        if (ui.btnAttackLbl) ui.btnAttackLbl.textContent = '💣 L Bomb';
        if (ui.btnAttackSub) ui.btnAttackSub.textContent = `BOMBS: ${p.ammoBomb}`;
        ui.btnWeaponLbl.textContent = '💣 Bomb';
        if (ui.btnWeaponSub) ui.btnWeaponSub.textContent = `Bombs: ${p.ammoBomb}`;
    }
}

export function syncHUD() {
    const p = state.player;
    const cashInt = Math.floor(state.cash);
    if (cashInt !== _lastCash) {
        _lastCash = cashInt;
        ui.cashVal.textContent = `₹${cashInt.toLocaleString()}`;
    }

    const stars = ui.starsWrap.children;
    for (let i = 0; i < 4; i++) {
        stars[i].classList.toggle('on', i < state.stars);
        stars[i].classList.toggle('alert', i < state.stars && state.stars >= 3);
    }
    if (ui.wantedObj) {
        const objs = {
            1: 'BRIBE THE POLICE OFFICER',
            2: 'BRIBE THE POLICE TEAM',
            3: "REACH BABU'S HOUSE",
            4: "REACH NETA'S HOUSE"
        };
        const txt = objs[state.stars] || '';
        if (txt) {
            ui.wantedObj.textContent = txt;
            ui.wantedObj.classList.add('visible');
            ui.wantedObj.classList.toggle('urgent', state.stars >= 3);
        } else {
            ui.wantedObj.classList.remove('visible', 'urgent');
        }
    }

    const hpPct = Math.round((p.hp / p.maxHp) * 100);
    if (hpPct !== _lastHpPct) {
        _lastHpPct = hpPct;
        ui.hpVal.textContent = `${hpPct}%`;
        ui.hpFill.style.width = `${hpPct}%`;
    }

    if (p.aircraft) {
        const a = p.aircraft;
        if (ui.modeBadge) ui.modeBadge.textContent = `${a.spec.icon} ${a.spec.name} • ALT ${Math.max(0, Math.round(a.y - 1.6))}m`;
        if (ui.speedBadge) ui.speedBadge.textContent = `${Math.round(a.speed * 3.6)} km/h`;
        if (ui.vehHpBlock) ui.vehHpBlock.classList.remove('visible');
        if (ui.btnEnterLbl) ui.btnEnterLbl.textContent = '🚶 Exit';
        if (ui.btnAttack) ui.btnAttack.classList.add('disabled');
        if (ui.sandCargoBlock) ui.sandCargoBlock.classList.remove('visible');
    } else if (p.vehicle) {
        const v = p.vehicle;
        if (ui.modeBadge) ui.modeBadge.textContent = `${v.spec.icon} ${v.spec.name}`;
        if (ui.speedBadge) ui.speedBadge.textContent = `${Math.round(Math.hypot(v.vx, v.vz) * 3.2)} km/h`;
        if (ui.vehHpBlock) {
            ui.vehHpBlock.classList.add('visible');
            const vp = Math.round((v.hp / v.maxHp) * 100);
            ui.vehHpVal.textContent = `${vp}%`;
            ui.vehHpFill.style.width = `${vp}%`;
        }
        if (ui.btnEnterLbl) ui.btnEnterLbl.textContent = '🚶 Exit';
        if (ui.btnAttack) ui.btnAttack.classList.remove('disabled');
        if (ui.sandCargoBlock) {
            const showCargo = v.kind === 'tipper';
            ui.sandCargoBlock.classList.toggle('visible', showCargo);
            if (showCargo) {
                const pct = Math.round(v.sandLoad || 0);
                ui.sandCargoVal.textContent = `${pct}%`;
                ui.sandCargoFill.style.width = `${pct}%`;
            }
        }
    } else {
        const wNames = ['', '✊ Bare Fists', '🏏 Bamboo Lathi', '🔫 Desi Katta', '💣 Petrol Bomb'];
        const wStr = wNames[p.weapon] || '✊ Bare Fists';
        if (ui.modeBadge) ui.modeBadge.textContent = `🚶 On Foot • ${wStr}`;
        if (ui.speedBadge) ui.speedBadge.textContent = `${Math.round(Math.hypot(p.vx, p.vz) * 2.5)} km/h`;
        if (ui.vehHpBlock) ui.vehHpBlock.classList.remove('visible');
        if (ui.btnEnterLbl) ui.btnEnterLbl.textContent = state.nearVeh ? '🚗 Steal' : '🚗 Enter';
        if (ui.btnAttack) ui.btnAttack.classList.remove('disabled');
        if (ui.sandCargoBlock) ui.sandCargoBlock.classList.remove('visible');
    }
    updateWeaponUI();

    if (ui.mobileActions) {
        const onFoot = !p.vehicle && !p.aircraft;
        const inAir = !!p.aircraft;
        const canEnter = !!(p.vehicle || p.aircraft || state.nearVeh || state.nearAircraft);
        if (ui.mBtnKick) ui.mBtnKick.classList.toggle('m-hidden', !onFoot);
        if (ui.mBtnEnter) {
            ui.mBtnEnter.classList.toggle('m-hidden', !canEnter);
            ui.mBtnEnter.textContent = (p.vehicle || p.aircraft) ? '🚶' : '🚗';
        }
        if (ui.mBtnJump) ui.mBtnJump.classList.toggle('m-hidden', !onFoot);
        const canE = !!(
            (ui.policeBribePill && ui.policeBribePill.classList.contains('visible')) ||
            (ui.bribeOfficePill && ui.bribeOfficePill.classList.contains('visible')) ||
            (ui.kabzaPromptPill && ui.kabzaPromptPill.classList.contains('visible')) ||
            (ui.paperPromptPill && ui.paperPromptPill.classList.contains('visible')) ||
            (ui.chaiPromptPill && ui.chaiPromptPill.classList.contains('visible')) ||
            (ui.sandPill && ui.sandPill.classList.contains('visible'))
        );
        const bx = p.vehicle ? p.vehicle.x : p.x;
        const bz = p.vehicle ? p.vehicle.z : p.z;
        const nearClosedCp = !!(state.checkpoints && state.checkpoints.some(
            cp => dist2D(bx, bz, cp.x, cp.z) < 22 && cp.openTimer <= 0 && cp.brokenTimer <= 0
        ));
        const canB = state.cash >= COSTS.BRIBE && ((state.stars > 0 && state.stars < 3) || nearClosedCp);
        const canV = !!(
            ui.haftaPromptPill &&
            ui.haftaPromptPill.classList.contains('visible') &&
            ui.haftaPromptPill.textContent.includes('[V]')
        );
        if (ui.mBtnE) ui.mBtnE.classList.toggle('m-hidden', !canE);
        if (ui.mBtnB) ui.mBtnB.classList.toggle('m-hidden', !canB);
        if (ui.mBtnV) ui.mBtnV.classList.toggle('m-hidden', !canV);
        if (ui.mBtnClimb) ui.mBtnClimb.style.display = inAir ? 'flex' : 'none';
        if (ui.mBtnDesc) ui.mBtnDesc.style.display = inAir ? 'flex' : 'none';
        if (ui.mBtnLand) {
            ui.mBtnLand.style.display = inAir ? 'flex' : 'none';
            ui.mBtnLand.classList.toggle('pressed', !!(inAir && p.aircraft && p.aircraft.landingMode));
        }
    }

    if (ui.infVal && ui.infFill && ui.rankLbl) {
        const infPct = Math.round(state.influence);
        ui.infVal.textContent = `${infPct}%`;
        ui.infFill.style.width = `${infPct}%`;
        let rank = RANKS[0].label;
        for (const r of RANKS) if (state.influence >= r.min) rank = r.label;
        ui.rankLbl.textContent = state.freeRoam ? `${rank} (Free Roam)` : rank;
    }

    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;
    if (state.mission && ui.pagerDist) {
        ui.pagerDist.textContent = `${Math.round(dist2D(px, pz, state.mission.tx, state.mission.tz))}m`;
    }

    if (ui.cdBribe) ui.cdBribe.style.width = `${(p.bribeCd / CDS.BRIBE) * 100}%`;
    if (ui.btnBribe) ui.btnBribe.classList.toggle('disabled', p.bribeCd > 0 || state.cash < COSTS.BRIBE || state.stars >= 3);
    if (ui.cdFlare) ui.cdFlare.style.width = '0%';

    if (state.customWaypoint && dist2D(px, pz, state.customWaypoint.x, state.customWaypoint.z) < 12) {
        showToast(`📍 Arrived at ${state.customWaypoint.label}!`, '#ec4899');
        clearCustomWaypoint();
    }
    const radarInterval = engine.isMobileTouch ? 0.11 : 0.055;
    if (state.time - _lastRadarTime >= radarInterval || state.time < _lastRadarTime) {
        _lastRadarTime = state.time;
        renderRadar(
            p.aircraft ? p.aircraft.x : (p.vehicle ? p.vehicle.x : p.x),
            p.aircraft ? p.aircraft.z : (p.vehicle ? p.vehicle.z : p.z),
            p.aircraft ? p.aircraft.yaw : (p.vehicle ? p.vehicle.yaw : p.yaw)
        );
    }
}

