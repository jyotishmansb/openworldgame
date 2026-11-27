import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { PRINT_PRESS_POS, COACHING_POS, WORLD_HALF } from '../config/constants.js';
import { clamp, dist2D, rand, pick } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, setNews } from '../ui/Notifications.js';
import { makeBillboardTexture, makeSignSprite, mountSignOnPole } from '../utils/Textures.js';
import { engine, state } from '../core/State.js';

export function buildPaperLeakSites(city) {
    const { mats } = engine;
    const px = PRINT_PRESS_POS.x, pz = PRINT_PRESS_POS.z;
    const pGrp = new THREE.Group();
    pGrp.position.set(px, 0, pz);

    const pressWallMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.72 });
    const pressBaseMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 });
    const pressAccentMat = new THREE.MeshStandardMaterial({ color: '#6d28d9', roughness: 0.5 });
    const pressGoldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });
    const paperRollMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
    const shutterMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.35, roughness: 0.55 });

    // Concrete plinth & loading apron
    const pressPlinth = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.45, 10.0), mats.darkConc);
    pressPlinth.position.set(0, 0.22, -6.5); pressPlinth.receiveShadow = true;
    const loadingApron = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.12, 3.4), mats.concrete);
    loadingApron.position.set(0, 0.06, -0.4); loadingApron.receiveShadow = true;

    // Main building body + lower dark wainscot + purple/gold fascia bands
    const pressBody = new THREE.Mesh(new THREE.BoxGeometry(12.2, 6.8, 9.0), pressWallMat);
    pressBody.position.set(0, 3.85, -6.5); pressBody.castShadow = true; pressBody.receiveShadow = true;
    const pressWainscot = new THREE.Mesh(new THREE.BoxGeometry(12.32, 1.6, 9.12), pressBaseMat);
    pressWainscot.position.set(0, 1.25, -6.5);
    const pressBand = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.75, 9.2), pressAccentMat);
    pressBand.position.set(0, 6.85, -6.5);
    const pressGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(12.46, 0.22, 9.26), pressGoldMat);
    pressGoldTrim.position.set(0, 6.38, -6.5);
    const pressRoof = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.4, 9.4), mats.darkConc);
    pressRoof.position.set(0, 7.45, -6.5);

    // Sawtooth industrial roof bays + skylights + exhaust stacks
    for (let bx = -3.8; bx <= 3.8; bx += 3.8) {
        const bay = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.15, 8.2), pressBaseMat);
        bay.position.set(bx, 8.2, -6.5); bay.castShadow = true;
        const skylight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 7.6), mats.winGlass);
        skylight.position.set(bx + 1.66, 8.2, -6.5);
        pGrp.add(bay, skylight);
    }
    [-4.4, -2.6].forEach((sx) => {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 2.4, 10), mats.pole);
        stack.position.set(sx, 8.85, -9.8); stack.castShadow = true;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 10), pressAccentMat);
        cap.position.set(sx, 10.08, -9.8);
        pGrp.add(stack, cap);
    });

    // Vertical structural pilasters & upper industrial windows
    for (let pxOff = -5.8; pxOff <= 5.8; pxOff += 2.9) {
        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.8, 0.3), pressBaseMat);
        pilaster.position.set(pxOff, 3.85, -1.92);
        pGrp.add(pilaster);
    }
    [-4.35, 4.35].forEach((wx) => {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 0.18), mats.winGlass);
        win.position.set(wx, 5.1, -1.96);
        pGrp.add(win);
    });

    // Loading bay rolling shutter + canopy + safety bollards
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.5, 0.22), shutterMat);
    shutter.position.set(0, 2.2, -1.96);
    for (let sy = 0.85; sy <= 3.65; sy += 0.45) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.08, 0.26), pressBaseMat);
        rib.position.set(0, sy, -1.95);
        pGrp.add(rib);
    }
    const dockCanopy = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.26, 2.3), pressAccentMat);
    dockCanopy.position.set(0, 4.35, -0.95); dockCanopy.castShadow = true;
    const dockCanopyTrim = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.12, 2.4), pressGoldMat);
    dockCanopyTrim.position.set(0, 4.52, -0.95);
    [-2.75, 2.75].forEach((bx) => {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.1, 8), pressGoldMat);
        bollard.position.set(bx, 0.55, -1.4);
        const topBand = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.22, 8), mats.hazard);
        topBand.position.set(bx, 0.95, -1.4);
        pGrp.add(bollard, topBand);
    });

    // Facade signboard
    const pressBbTex = makeBillboardTexture('STATE PRINTING PRESS', 'CONFIDENTIAL • EXAM PAPERS', '#4c1d95', '#fef08a');
    const pressBoard = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.65, 0.2), new THREE.MeshLambertMaterial({ map: pressBbTex }));
    pressBoard.position.set(0, 5.7, -1.85);

    // Industrial paper rolls & sealed exam cartons on the side of loading yard
    [-4.3, -3.1].forEach((rx, idx) => {
        const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 1.6), mats.wood);
        pallet.position.set(rx, 0.08, -0.5);
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.35, 12), paperRollMat);
        roll.rotation.x = Math.PI / 2;
        roll.position.set(rx, 0.61, -0.5); roll.castShadow = true;
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.38, 8), mats.wood);
        core.rotation.x = Math.PI / 2;
        core.position.set(rx, 0.61, -0.5);
        pGrp.add(pallet, roll, core);
        if (idx === 0) {
            const topRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.32, 12), paperRollMat);
            topRoll.rotation.x = Math.PI / 2;
            topRoll.position.set(-3.7, 1.32, -0.5); topRoll.castShadow = true;
            pGrp.add(topRoll);
        }
    });
    const cartonStack = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.15, 1.3), mats.wood);
    cartonStack.position.set(4.1, 0.58, -0.6); cartonStack.castShadow = true;
    const sealBand = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.18, 1.34), pressAccentMat);
    sealBand.position.set(4.1, 0.85, -0.6);
    pGrp.add(cartonStack, sealBand);

    const pressRing = new THREE.Mesh(
        new THREE.RingGeometry(5.5, 7.0, 24),
        new THREE.MeshBasicMaterial({ color: '#a855f7', side: THREE.DoubleSide })
    );
    pressRing.rotation.x = -Math.PI / 2;
    pressRing.position.set(0, 0.14, 3.5);

    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 1.6), mats.wood);
    crate.position.set(0, 0.45, 3.5);
    const paperBundle = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.9), new THREE.MeshLambertMaterial({ color: '#f8fafc' }));
    paperBundle.position.set(0, 1.18, 3.5);

    const pressSign = makeSignSprite('🖨️ EXAM PRINTING PRESS (PAPER LEAK)', '#7c3aed', '#fef08a');
    mountSignOnPole(pGrp, pressSign, 0, 10.6, -2.1, 9.6);

    pGrp.add(pressPlinth, loadingApron, pressBody, pressWainscot, pressBand, pressGoldTrim, pressRoof, shutter, dockCanopy, dockCanopyTrim, pressBoard, pressRing, crate, paperBundle);
    city.add(pGrp);
    state.buildings.push({ x: px, z: pz - 6.5, hw: 6.2, hd: 4.7 });

    const cx = COACHING_POS.x, cz = COACHING_POS.z;
    const cGrp = new THREE.Group();
    cGrp.position.set(cx, 0, cz);

    const coachBlue = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.55 });
    const coachWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    const coachYellow = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });

    const cPlinth = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.6, 11.4), mats.darkConc);
    cPlinth.position.set(0, 0.3, -6.0); cPlinth.receiveShadow = true;
    const cSteps = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.35, 1.6), mats.concrete);
    cSteps.position.set(0, 0.17, -0.1);

    const coachBody = new THREE.Mesh(new THREE.BoxGeometry(13.6, 10.2, 9.6), coachWhite);
    coachBody.position.set(0, 5.7, -6.0); coachBody.castShadow = true; coachBody.receiveShadow = true;
    const coachTrim = new THREE.Mesh(new THREE.BoxGeometry(14.0, 1.2, 10.0), coachBlue);
    coachTrim.position.set(0, 10.4, -6.0);
    const coachYellowBand = new THREE.Mesh(new THREE.BoxGeometry(14.1, 0.55, 10.1), coachYellow);
    coachYellowBand.position.set(0, 9.6, -6.0);
    const coachRoof = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.45, 10.2), mats.darkConc);
    coachRoof.position.set(0, 11.2, -6.0);

    for (let fl = 0; fl < 3; fl++) {
        const wy = 2.6 + fl * 2.8;
        for (let wx = -4.6; wx <= 4.6; wx += 2.3) {
            if (fl === 0 && Math.abs(wx) < 1.5) continue;
            const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.75, 0.2), mats.winGlass);
            win.position.set(wx, wy, -1.15);
            cGrp.add(win);
        }
    }
    for (let fx = -5.8; fx <= 5.8; fx += 2.9) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 9.2, 0.45), coachBlue);
        fin.position.set(fx, 5.2, -1.1);
        cGrp.add(fin);
    }

    const cDoor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.0, 0.22), mats.winGlass);
    cDoor.position.set(0, 2.1, -1.15);
    const cCanopy = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.3, 2.4), coachBlue);
    cCanopy.position.set(0, 3.9, -0.2);
    const cCanopyTrim = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 2.5), coachYellow);
    cCanopyTrim.position.set(0, 4.1, -0.2);

    const cBbTex = makeBillboardTexture('COACHING CENTER', 'AIR-1 GUARANTEED! • 2026', '#1e40af', '#facc15');
    const cBbBoard = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.4, 0.28), new THREE.MeshLambertMaterial({ map: cBbTex }));
    cBbBoard.position.set(0, 13.2, -2.4);
    [-3.5, 3.5].forEach((bx) => {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6), mats.pole);
        st.position.set(bx, 12.1, -2.4);
        cGrp.add(st);
    });

    const frontBoardTex = makeBillboardTexture('COACHING CENTER', 'ADMISSIONS OPEN', '#1e40af', '#ffffff');
    const frontBoard = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, 0.22), new THREE.MeshLambertMaterial({ map: frontBoardTex }));
    frontBoard.position.set(-4.8, 2.5, 1.2);
    [-6.8, -2.8].forEach((px) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.6, 6), mats.pole);
        post.position.set(px, 1.3, 1.2);
        cGrp.add(post);
    });
    cGrp.add(frontBoard);

    const cTank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 10), mats.tire);
    cTank.position.set(-4.5, 12.2, -8.5);
    const sideAwning = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 3.6), coachYellow);
    sideAwning.position.set(7.6, 3.6, -6.0);

    const coachSign = makeSignSprite('🏫 COACHING CENTER', '#1e40af', '#fef08a');
    mountSignOnPole(cGrp, coachSign, 0, 15.8, -2.4, 14.8);

    const mainRing = new THREE.Mesh(
        new THREE.RingGeometry(5.5, 7.0, 24),
        new THREE.MeshBasicMaterial({ color: '#22c55e', side: THREE.DoubleSide })
    );
    mainRing.rotation.x = -Math.PI / 2;
    mainRing.position.set(0, 0.14, 4.5);
    mainRing.visible = false;

    const sideRing = new THREE.Mesh(
        new THREE.RingGeometry(5.5, 7.0, 24),
        new THREE.MeshBasicMaterial({ color: '#f97316', side: THREE.DoubleSide })
    );
    sideRing.rotation.x = -Math.PI / 2;
    sideRing.position.set(11.0, 0.14, -6.0);
    sideRing.visible = false;

    const coachBeacon = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 2.2, 68, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: '#a855f7', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })
    );
    coachBeacon.position.set(0, 34, 4.5);
    coachBeacon.visible = false;

    cGrp.add(cPlinth, cSteps, coachBody, coachTrim, coachYellowBand, coachRoof, cDoor, cCanopy, cCanopyTrim, cBbBoard, cTank, sideAwning, mainRing, sideRing, coachBeacon);
    city.add(cGrp);
    state.buildings.push({ x: cx, z: cz - 6.0, hw: 7.0, hd: 5.0 });

    state.paperSites = {
        pressX: px, pressZ: pz + 3.5, pressR: 11.5, paperBundle,
        mainX: cx, mainZ: cz + 4.5,
        sideX: cx + 11.0, sideZ: cz - 6.0,
        mainRing, sideRing, coachBeacon
    };
}

export function startPaperLeakMission() {
    if (state.paperLeak && state.paperLeak.active) return;
    if (!state.paperSites) return;
    const ps = state.paperSites;
    ps.paperBundle.visible = false;
    ps.mainRing.visible = true;
    ps.sideRing.visible = false;
    ps.coachBeacon.position.set(0, 34, 4.5);
    ps.coachBeacon.visible = true;

    state.stars = 0; state.heat = 0; state.bustedMeter = 0;
    state.paperLeak = {
        active: true,
        timer: 180.0,
        mediaAttention: 0,
        useSideGate: false,
        twistChecked: false,
        willTwist: Math.random() < 0.55,
        callTimer: 12.0,
        callIdx: 0,
        phoneShowTimer: 0,
        incidentTimer: 16.0,
        incident: null,
        lastMedWarn: false,
        lastHighWarn: false
    };

    sfx.tenderWin();
    showToast('📄 EXAM PAPERS STOLEN! Drive smoothly to Coaching Centre in 3:00!', '#e9d5ff');
    setNews('BREAKING: Mysterious bundle vanishes from State Exam Printing Press!');
}

export function showPaperPhoneCall(msg) {
    const pl = state.paperLeak;
    if (!pl) return;
    pl.phoneShowTimer = 5.5;
    if (ui.paperPhoneTxt) ui.paperPhoneTxt.textContent = msg;
    if (ui.paperPhoneCall) ui.paperPhoneCall.classList.add('visible');
    sfx.bribeSuccess();
}

export function spawnPaperIncident(px, pz, pyaw) {
    const { scene } = engine;
    const pl = state.paperLeak;
    if (!pl || pl.incident) return;
    const aheadX = clamp(px + Math.sin(pyaw) * 42, -WORLD_HALF + 20, WORLD_HALF - 20);
    const aheadZ = clamp(pz + Math.cos(pyaw) * 42, -WORLD_HALF + 20, WORLD_HALF - 20);
    const types = ['cow', 'wedding', 'rally', 'vip', 'auto', 'cop'];
    const kind = pick(types);

    const grp = new THREE.Group();
    grp.position.set(aheadX, 0, aheadZ);
    let label = '';

    if (kind === 'cow') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 2.0), new THREE.MeshLambertMaterial({ color: '#f8fafc' }));
        body.position.y = 0.85;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.7), new THREE.MeshLambertMaterial({ color: '#cbd5e1' }));
        head.position.set(0, 1.15, 1.15);
        grp.add(body, head);
        label = '🐄 HOLY COW BLOCKING ROAD!';
    } else if (kind === 'wedding') {
        for (let i = -1; i <= 1; i++) {
            const dancer = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 1.6, 6), new THREE.MeshLambertMaterial({ color: pick(['#ec4899', '#eab308', '#ef4444']) }));
            dancer.position.set(i * 2.2, 0.8, 0);
            grp.add(dancer);
        }
        label = '🎺 BARAAT WEDDING PROCESSION!';
    } else if (kind === 'rally') {
        for (let i = -1; i <= 1; i++) {
            const flag = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.2), new THREE.MeshLambertMaterial({ color: '#ff7a18' }));
            flag.position.set(i * 2.4, 1.0, 0);
            grp.add(flag);
        }
        label = '🚩 RALLY TRAFFIC CONGESTION!';
    } else if (kind === 'vip') {
        const car = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.2, 4.6), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
        car.position.y = 0.75;
        grp.add(car);
        label = '🚙 VIP CONVOY BLOCKING LANE!';
    } else if (kind === 'auto') {
        const auto = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 2.8), new THREE.MeshLambertMaterial({ color: '#15803d' }));
        auto.position.y = 0.85;
        grp.add(auto);
        label = '🛺 STALLED AUTO-RICKSHAW!';
    } else {
        const cop = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 1.75, 6), new THREE.MeshLambertMaterial({ color: '#92400e' }));
        cop.position.y = 0.88;
        grp.add(cop);
        label = '👮 TRAFFIC COP: SLOW DOWN!';
    }

    const sp = makeSignSprite(label, '#0f172a', '#fde047');
    sp.position.y = 3.6;
    grp.add(sp);
    scene.add(grp);

    pl.incident = { kind, grp, x: aheadX, z: aheadZ, life: 20.0, hit: false };
    showToast(label, '#fde047');
}

export function finishPaperLeakMission(outcome, msg, cashReward) {
    const { scene } = engine;
    const pl = state.paperLeak;
    if (!pl) return;
    if (pl.incident && pl.incident.grp) scene.remove(pl.incident.grp);
    state.paperLeak = null;

    if (state.paperSites) {
        state.paperSites.paperBundle.visible = true;
        state.paperSites.mainRing.visible = false;
        state.paperSites.sideRing.visible = false;
        state.paperSites.coachBeacon.visible = false;
    }
    if (ui.paperHud) ui.paperHud.classList.remove('visible');
    if (ui.paperPhoneCall) ui.paperPhoneCall.classList.remove('visible');

    const isSuccess = outcome === 'PERFECT' || outcome === 'MESSY';
    if (isSuccess) {
        state.cash += cashReward;
        state.stats.cashCollected += cashReward;
        state.influence = clamp(state.influence + (outcome === 'PERFECT' ? 20 : 10), 0, 100);
        sfx.tenderWin();
    } else {
        sfx.wasted();
    }

    setNews(msg);
    if (ui.kabzaResultModal) {
        ui.kabzaResultTitle.textContent = outcome === 'PERFECT'
            ? '🏆 PERFECT PAPER DELIVERY!'
            : (outcome === 'MESSY' ? '📰 MESSY DELIVERY!' : (outcome === 'LATE' ? '⏰ LATE DELIVERY!' : '📺 PAPER LEAK EXPOSED!'));
        ui.kabzaResultTitle.style.color = isSuccess ? '#4ade80' : '#ef4444';
        ui.kabzaResultDesc.textContent = isSuccess
            ? `${msg} Reward: +₹${cashReward.toLocaleString()}!`
            : msg;
        ui.kabzaRetryBtn.style.display = 'none';
        ui.kabzaResultModal.classList.add('visible');
    }
}

export function tryStartOrDeliverPaperLeak() {
    if (state.mode !== 'PLAYING' || !state.player || !state.paperSites) return false;
    const p = state.player;
    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;
    const ps = state.paperSites;

    if (!state.paperLeak) {
        if (dist2D(px, pz, ps.pressX, ps.pressZ) < ps.pressR) {
            startPaperLeakMission();
            return true;
        }
        return false;
    }

    const pl = state.paperLeak;
    const gx = pl.useSideGate ? ps.sideX : ps.mainX;
    const gz = pl.useSideGate ? ps.sideZ : ps.mainZ;
    if (dist2D(px, pz, gx, gz) < 11.5) {
        if (pl.mediaAttention >= 50) {
            finishPaperLeakMission('MESSY', 'BREAKING NEWS: Questionable questions! Reduced payout!', 20000);
        } else {
            finishPaperLeakMission('PERFECT', 'Education system successfully compromised!', 45000);
        }
        return true;
    }
    return false;
}

export function updatePaperLeakMission(dt) {
    const { scene } = engine;
    const p = state.player;
    const ps = state.paperSites;
    if (!p || !ps) return;
    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;

    if (!state.paperLeak) {
        if (ui.paperHud) ui.paperHud.classList.remove('visible');
        if (ui.paperPhoneCall) ui.paperPhoneCall.classList.remove('visible');

        if (ui.paperPromptPill) {
            if (dist2D(px, pz, ps.pressX, ps.pressZ) < ps.pressR) {
                ui.paperPromptPill.textContent = '🖨️ Steal Exam Papers! [E] or Tap to Start PAPER LEAK';
                ui.paperPromptPill.classList.add('visible');
            } else {
                ui.paperPromptPill.classList.remove('visible');
            }
        }
        return;
    }

    const pl = state.paperLeak;
    pl.timer = Math.max(0, pl.timer - dt);
    if (ps.coachBeacon) ps.coachBeacon.rotation.y += dt * 1.4;

    if (pl.phoneShowTimer > 0) {
        pl.phoneShowTimer -= dt;
        if (pl.phoneShowTimer <= 0 && ui.paperPhoneCall) ui.paperPhoneCall.classList.remove('visible');
    }

    const gx = pl.useSideGate ? ps.sideX : ps.mainX;
    const gz = pl.useSideGate ? ps.sideZ : ps.mainZ;
    const distGate = dist2D(px, pz, gx, gz);

    if (!pl.twistChecked && distGate < 85) {
        pl.twistChecked = true;
        if (pl.willTwist) {
            pl.useSideGate = true;
            ps.mainRing.visible = false;
            ps.sideRing.visible = true;
            ps.coachBeacon.position.set(11.0, 34, -6.0);
            showPaperPhoneCall('Coaching Owner: "Bhai, main gate se mat aana. Media is outside! Side entrance se aa!"');
        }
    }

    pl.callTimer -= dt;
    if (pl.callTimer <= 0) {
        pl.callTimer = 28.0;
        const calls = [
            'Coaching Owner: "Where are you? Students are waiting!"',
            'Printing Press Employee: "Someone discovered the missing papers!"',
            'Rival Broker: "Sell the papers to me. I\'ll pay double!"'
        ];
        showPaperPhoneCall(calls[pl.callIdx % calls.length]);
        pl.callIdx++;
    }

    if (pl.incident) {
        const inc = pl.incident;
        inc.life -= dt;
        const dInc = dist2D(px, pz, inc.x, inc.z);
        if (!inc.hit && dInc < 4.5) {
            inc.hit = true;
            const spd = p.vehicle ? Math.hypot(p.vehicle.vx, p.vehicle.vz) : Math.hypot(p.vx, p.vz);
            if (inc.kind === 'cop' && spd > 16) {
                pl.mediaAttention = Math.min(100, pl.mediaAttention + 18);
                showToast('👮 Speeding past Traffic Cop raised Media Attention!', '#fb923c');
            } else if (spd > 10) {
                pl.mediaAttention = Math.min(100, pl.mediaAttention + 14);
                sfx.crash(false);
                showToast('💥 Road Incident Hit! +Media Attention!', '#f87171');
            }
        }
        if (inc.life <= 0 || dInc > 68) {
            scene.remove(inc.grp);
            pl.incident = null;
        }
    } else if (p.vehicle && distGate > 70) {
        pl.incidentTimer -= dt;
        if (pl.incidentTimer <= 0) {
            pl.incidentTimer = rand(22, 30);
            spawnPaperIncident(px, pz, p.vehicle.yaw);
        }
    }

    const onMainRoad = Math.abs(pz) < 70 && Math.abs(px) < 180;
    const curSpd = p.vehicle ? Math.hypot(p.vehicle.vx, p.vehicle.vz) : 0;
    if (curSpd > 29 && onMainRoad) {
        pl.mediaAttention = Math.min(100, pl.mediaAttention + dt * 2.2);
    } else {
        pl.mediaAttention = Math.max(0, pl.mediaAttention - dt * 0.8);
    }

    if (pl.mediaAttention >= 25 && !pl.lastMedWarn) {
        pl.lastMedWarn = true;
        showToast('📱 Bystanders are recording your reckless driving!', '#facc15');
    }
    if (pl.mediaAttention >= 50 && !pl.lastHighWarn) {
        pl.lastHighWarn = true;
        setNews('MEDIA ALERT: Suspicious vehicle speeding near Exam Press — Reporters alerted!');
    }

    if (ui.paperPromptPill) {
        if (distGate < 11.5) {
            ui.paperPromptPill.textContent = '📄 Reached Gate! Press [E] or Tap to Hand Over Papers!';
            ui.paperPromptPill.classList.add('visible');
        } else {
            ui.paperPromptPill.classList.remove('visible');
        }
    }

    if (ui.paperHud) {
        ui.paperHud.classList.add('visible');
        const mins = Math.floor(pl.timer / 60);
        const secs = Math.floor(pl.timer % 60);
        ui.paperTimerLbl.textContent = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
        ui.paperDestLbl.textContent = pl.useSideGate ? 'Coaching Side Entrance (Back)' : 'Coaching Centre (Main Gate)';
        ui.paperDistLbl.textContent = `${Math.round(distGate)}m`;
        ui.paperMediaFill.style.width = `${pl.mediaAttention}%`;
        const lvl = pl.mediaAttention >= 80 ? 'CRITICAL' : (pl.mediaAttention >= 50 ? 'HIGH' : (pl.mediaAttention >= 25 ? 'MEDIUM' : 'LOW'));
        ui.paperMediaLvl.textContent = lvl;
        ui.paperMediaLvl.style.color = pl.mediaAttention >= 80 ? '#ef4444' : (pl.mediaAttention >= 50 ? '#fb923c' : (pl.mediaAttention >= 25 ? '#facc15' : '#4ade80'));
    }

    if (pl.timer <= 0) {
        finishPaperLeakMission('LATE', 'Students have already entered the examination hall!', 0);
    } else if (pl.mediaAttention >= 100) {
        finishPaperLeakMission('EXPOSED', 'LIVE TV BREAKING NEWS: Paper leak exposed! Deal cancelled!', 0);
    }
}

