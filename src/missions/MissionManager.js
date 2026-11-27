import { VICTORY_STAGE_POS, PARTY_HQ_POS } from '../config/constants.js';
import { clamp, dist2D, rand, pick } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, setNews } from '../ui/Notifications.js';
import { flipBillboard, makeSignSprite } from '../utils/Textures.js';
import { spawnBarricade } from '../world/Props.js';
import { spawnVehicle } from '../entities/VehicleManager.js';
import { spawnNpc } from '../npc/NPCManager.js';
import { addHeat } from '../police/WantedSystem.js';
import { engine, state } from '../core/State.js';

export function updatePagerUI() {
    if (!ui.pagerFrom) return;
    const m = state.mission;
    if (!m) {
        ui.pagerFrom.textContent = "📟 NETAJI'S PA";
        if (ui.pagerTitle) ui.pagerTitle.textContent = 'Next Tender Incoming...';
        if (ui.pagerDesc) ui.pagerDesc.textContent = 'Free roam: hijack rides, beat goons, or jump flyover ramps!';
        if (ui.pagerReward) ui.pagerReward.textContent = '';
        if (ui.pagerSub) ui.pagerSub.textContent = '';
        return;
    }
    ui.pagerFrom.textContent = `📟 ${m.from || "NETAJI'S PA"}`;
    if (ui.pagerTitle) ui.pagerTitle.textContent = m.title || 'Active Tender';
    if (ui.pagerDesc) ui.pagerDesc.textContent = m.desc || '';
    if (ui.pagerReward) ui.pagerReward.textContent = m.type === 'FINALE' ? '🏆 WIN ELECTION!' : `₹${(m.cash || 0).toLocaleString()} • +${m.inf || 0}% Inf`;
    if (ui.pagerSub) ui.pagerSub.textContent = m.sub || '';
}

export function checkBrawlMissionComplete() {
    const m = state.mission;
    if (!m || (m.type !== 'BRAWL' && m.type !== 'SABOTAGE')) return;
    m.title = `${m.type === 'SABOTAGE' ? 'Rival Flyover Sabotage' : 'Beat Rival Goons'} (${3 - m.goonsLeft}/3)`;
    updatePagerUI();
    if (m.goonsLeft <= 0) {
        completeMission('BREAKING: Rival syndicate crew sent packing after intense street showdown!');
    }
}

export function completeMission(headline) {
    const m = state.mission;
    if (!m) return;
    state.cash += m.cash;
    state.stats.cashCollected += m.cash;
    state.influence = clamp(state.influence + m.inf, 0, 100);
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 30);
    state.stats.tendersFixed++;

    sfx.tenderWin();
    showToast(`TENDER FIXED! +₹${m.cash} • +${m.inf}% Influence`, '#4ade80');
    setNews(headline);

    state.mission = null;
    if (state.beacon) state.beacon.visible = false;

    setTimeout(() => {
        if (state.mode === 'PLAYING' && !state.mission) assignNextMission();
    }, 1800);
}

export function showVictoryModal() {
    state.mode = 'VICTORY';
    sfx.setEngine(false, 0, 'cycle');
    sfx.tenderWin();

    if (ui.stVehs) ui.stVehs.textContent = state.stats.vehiclesStolen;
    if (ui.stBeaten) ui.stBeaten.textContent = state.stats.peopleBeaten;
    if (ui.stCash) ui.stCash.textContent = `₹${state.stats.cashCollected.toLocaleString()}`;
    if (ui.stBribes) ui.stBribes.textContent = state.stats.bribesPaid;
    if (ui.stTenders) ui.stTenders.textContent = state.stats.tendersFixed;
    if (ui.stStars) ui.stStars.textContent = `${state.stats.peakStars}★`;
    if (ui.statsSummary) {
        ui.statsSummary.innerHTML = `
            <div>Tenders Fixed: <strong>${state.stats.tendersFixed}</strong></div>
            <div>Cash Hoarded: <strong>₹${state.stats.cashCollected.toLocaleString()}</strong></div>
            <div>Police Heat Survived: <strong>${state.stats.peakStars} Stars</strong></div>
            <div>Stunts Launched: <strong>${state.stats.stuntsLanded}</strong></div>
            <div>Times Hospitalized: <strong>${state.stats.timesWasted}</strong></div>
            <div>Times In Custody: <strong>${state.stats.timesBusted}</strong></div>
        `;
    }
    ui.victoryModal.classList.remove('hidden');
}

export function assignNextMission() {
    if (state.mode !== 'PLAYING' && state.mode !== 'RECOVERING') return;
    const { scene } = engine;

    if (state.influence >= 100 && !state.won) {
        state.mission = {
            type: 'FINALE',
            from: 'ELECTION COMMISSION',
            title: '🏆 GRAND FINALE: VICTORY STAGE',
            desc: 'Police & Rivals are converging! Reach the Municipal HQ Victory Stage (North) to win the Election!',
            tx: VICTORY_STAGE_POS.x, tz: VICTORY_STAGE_POS.z,
            cash: 5000, inf: 0
        };
        addHeat(85);
        setNews('ELECTION CLIMAX: 100% Influence reached! Police & Rival Syndicates converge on Municipal HQ!');
        showToast('🏆 GRAND FINALE! Race to Municipal HQ!', '#facc15');
        updatePagerUI();
        return;
    }

    const pool = ['BRAWL', 'THEFT', 'FUNDS', 'RALLY_VIP'];
    const chosen = pool[state.missionIdx % pool.length];
    state.missionIdx++;

    if (chosen === 'BRAWL') {
        const site = pick(state.flyovers);
        if (site) {
            for (let i = 0; i < 3; i++) {
                const g = spawnNpc('goon', site.x + rand(-11, 11), site.z + rand(-11, 11));
                g.missionGoon = true;
            }
            const city = scene.getObjectByName('CITY_WORLD');
            if (city) {
                spawnBarricade(city, site.x + 8, site.z + 6, 0);
                spawnBarricade(city, site.x - 8, site.z - 6, 0.5);
            }

            state.mission = {
                type: 'BRAWL',
                from: 'CONTRACTOR SHUKLA',
                title: 'Beat Rival Goons (0/3)',
                desc: `Head to ${site.name}, beat 3 red-shirt rival goons (Fists/Lathi or run them down) & smash their site!`,
                tx: site.x, tz: site.z,
                goonsLeft: 3, cash: 2200, inf: 26
            };
            setNews(`TURF CLASH: Rival syndicate goons occupy ${site.name} — fixer dispatched with lathi!`);
        }
    } else if (chosen === 'THEFT') {
        const wantKind = pick(['truck', 'suv', 'jcb']);
        const sx = pick([-112, 112, -56, 56]);
        const sz = pick([-112, -56, 56]);
        const targetV = spawnVehicle(wantKind, sx, sz, rand(0, 6.28), false);
        targetV.missionTag = 'THEFT_TARGET';
        const sp = makeSignSprite(`🎯 STEAL ${targetV.spec.name.toUpperCase()}`, '#f59e0b', '#0f172a');
        sp.position.y = 4.6;
        targetV.root.add(sp);
        targetV.badge = sp;

        state.mission = {
            type: 'THEFT', stage: 'STEAL', targetVeh: targetV,
            from: "NETAJI'S GARAGE",
            title: `Grand Theft: ${targetV.spec.name}`,
            desc: `Steal the marked ${targetV.spec.name} (Press F) and deliver it to Party HQ!`,
            tx: targetV.x, tz: targetV.z,
            destX: PARTY_HQ_POS.x, destZ: PARTY_HQ_POS.z,
            cash: 2400, inf: 26
        };
        setNews(`TENDER DEMAND: Party HQ urgently needs a "borrowed" ${targetV.spec.name} before sunset!`);
    } else if (chosen === 'FUNDS') {
        const spot = pick([{ x: -168, z: -56 }, { x: 168, z: -56 }, { x: -112, z: -168 }]);
        for (let i = 0; i < 2; i++) {
            const g = spawnNpc('goon', spot.x + rand(-5, 5), spot.z + rand(-5, 5));
            g.missionGoon = true;
        }
        state.mission = {
            type: 'FUNDS', stage: 'PICKUP',
            from: 'WARD 14 TREASURER',
            title: 'Election Fund Stash',
            desc: 'Grab the guarded Election Cash Briefcase and deliver it to the Party HQ Booth!',
            tx: spot.x, tz: spot.z,
            destX: PARTY_HQ_POS.x, destZ: PARTY_HQ_POS.z,
            cash: 2000, inf: 24
        };
        setNews('ELECTION CASH: Mysterious suitcase guarded by rival enforcers spotted near West Ward!');
    } else {
        const spot = pick([{ x: 168, z: 56 }, { x: -168, z: 56 }, { x: 56, z: -168 }]);
        state.mission = {
            type: 'RALLY_VIP',
            from: 'CAMPAIGN HQ',
            title: 'VIP Rally Stage Arrival',
            desc: 'Drive any VIP SUV, Motorbike, or Auto-Rickshaw to the Rally Stage and honk (H) to rally voters!',
            tx: spot.x, tz: spot.z,
            cash: 1900, inf: 25
        };
        setNews('CAMPAIGN TRAIL: Crowds gather waiting for the Fixer’s grand stage entry!');
    }

    updatePagerUI();
}

export function updateMission(dt, px, pz) {
    const m = state.mission;
    const p = state.player;
    if (!m) { state.beacon.visible = false; return; }

    state.beacon.visible = true;
    state.beacon.position.set(m.tx, 36, m.tz);
    state.beacon.rotation.y += dt * 1.4;
    const sc = 1 + Math.sin(state.time * 5) * 0.14;
    state.beacon.scale.set(sc, 1, sc);
    state.beacon.material.color.set(m.type === 'FINALE' ? '#ff7a18' : ((m.type === 'SABOTAGE' || m.type === 'BRAWL') ? '#ef4444' : '#facc15'));

    if (m.type === 'MOTORCADE') {
        if (dist2D(px, pz, m.destX, m.destZ) < 12) {
            completeMission('BREAKING: VIP Motorcade safely arrives at Party HQ under heavy security applause!');
        }
    } else if (m.type === 'SABOTAGE' || m.type === 'BRAWL') {
        // Handled via goon knockdowns & checkBrawlMissionComplete
    } else if (m.type === 'THEFT') {
        if (m.stage === 'STEAL') {
            m.tx = m.targetVeh.x; m.tz = m.targetVeh.z;
            if (p.vehicle === m.targetVeh) {
                m.stage = 'DELIVER';
                m.tx = m.destX; m.tz = m.destZ;
                m.desc = `Nice hijack! Deliver the ${m.targetVeh.spec.name} to Party HQ (South-East)!`;
                if (m.targetVeh.badge) m.targetVeh.badge.visible = false;
                addHeat(20);
                updatePagerUI();
            }
        } else {
            if (p.vehicle === m.targetVeh && dist2D(px, pz, m.destX, m.destZ) < 12) {
                completeMission(`BREAKING: Missing ${m.targetVeh.spec.name} spotted freshly repainted inside Party HQ!`);
            }
        }
    } else if (m.type === 'FUNDS') {
        if (m.timeLeft !== undefined) {
            m.timeLeft -= dt;
            if (m.timeLeft <= 0) {
                showToast('⚠️ Time expired on Election Fund Drop!', '#f87171');
                state.mission = null;
                state.beacon.visible = false;
                setTimeout(() => { if (state.mode === 'PLAYING') assignNextMission(); }, 1500);
                return;
            }
            if (ui.pagerSub) ui.pagerSub.textContent = `⏱️ ${Math.ceil(m.timeLeft)}s left`;
        }
        if (m.stage === 'PICKUP') {
            if (dist2D(px, pz, m.tx, m.tz) < 7.5) {
                m.stage = 'DELIVER';
                m.tx = m.destX; m.tz = m.destZ;
                m.desc = 'Briefcase grabbed! Race it to Party HQ — rival syndicate alerted!';
                sfx.cash();
                addHeat(22);
                showToast('💼 Election Cash Briefcase Grabbed!', '#facc15');
                updatePagerUI();
            }
        } else if (dist2D(px, pz, m.tx, m.tz) < 10) {
            completeMission('BREAKING: Emergency election fund drop reaches Ward 14 Booth right before polling!');
        }
    } else if (m.type === 'BILLBOARD') {
        if ((m.targetBb && m.targetBb.flipped) || dist2D(px, pz, m.tx, m.tz) < 9.5) {
            if (m.targetBb && !m.targetBb.flipped) flipBillboard(m.targetBb);
            completeMission('BREAKING: Fixer’s massive election hoarding now dominates Ward 14 skyline!');
        }
    } else if (m.type === 'RALLY_VIP') {
        if (dist2D(px, pz, m.tx, m.tz) < 11) {
            completeMission('BREAKING: Fixer makes grand stage entrance — cheering voters promise 100% turnout!');
        }
    } else if (m.type === 'FINALE') {
        if (dist2D(px, pz, m.tx, m.tz) < 11) {
            state.cash += m.cash;
            state.stats.cashCollected += m.cash;
            state.stats.tendersFixed++;
            state.mission = null;
            state.beacon.visible = false;
            showVictoryModal();
        }
    }
}
