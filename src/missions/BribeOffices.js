import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { PARTY_HQ_POS, BABU_OFFICE_POS } from '../config/constants.js';
import { clamp, lerp, dist2D, rand } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, setNews, spawnComicPopup } from '../ui/Notifications.js';
import { makeBillboardTexture, makeSignSprite, mountSignOnPole } from '../utils/Textures.js';
import { spawnBurst } from '../systems/Pools.js';
import { spawnVehicle } from '../entities/VehicleManager.js';
import { spawnNpc } from '../npc/NPCManager.js';
import { clearWantedStars, withdrawAllPolice } from '../police/WantedSystem.js';
import { engine, state } from '../core/State.js';

export function buildBribeOffices(city) {
    const { mats } = engine;
    state.bribeOffices = [];

    const nx = PARTY_HQ_POS.x, nz = PARTY_HQ_POS.z;
    const netaGroup = new THREE.Group();
    netaGroup.position.set(nx, 0, nz);

    const partySaffron = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.45 });
    const partyGreen = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 });
    const partyWhite = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.5 });
    const carpetMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.85 });

    const nPlinth = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.7, 11.4), mats.darkConc);
    nPlinth.position.set(0, 0.35, -6.2); nPlinth.receiveShadow = true;
    const nSteps = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.38, 1.8), mats.concrete);
    nSteps.position.set(0, 0.19, -0.1);
    const nCarpet = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 3.6), carpetMat);
    nCarpet.rotation.x = -Math.PI / 2; nCarpet.position.set(0, 0.72, -1.2);

    const nBody = new THREE.Mesh(new THREE.BoxGeometry(12.8, 6.8, 9.0), partyWhite);
    nBody.position.set(0, 4.1, -6.5); nBody.castShadow = true; nBody.receiveShadow = true;
    const nSaffronBand = new THREE.Mesh(new THREE.BoxGeometry(13.1, 1.15, 9.3), partySaffron);
    nSaffronBand.position.set(0, 7.1, -6.5);
    const nGreenBand = new THREE.Mesh(new THREE.BoxGeometry(13.1, 0.75, 9.3), partyGreen);
    nGreenBand.position.set(0, 1.1, -6.5);
    const nRoof = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.45, 9.8), mats.darkConc);
    nRoof.position.set(0, 7.85, -6.5);

    for (let wx = -4.5; wx <= 4.5; wx += 3.0) {
        const winTop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.8, 0.2), mats.winGlass);
        winTop.position.set(wx, 5.4, -1.95);
        netaGroup.add(winTop);
        if (Math.abs(wx) > 1.0) {
            const winBot = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.0, 0.2), mats.winGlass);
            winBot.position.set(wx, 2.7, -1.95);
            netaGroup.add(winBot);
        }
    }
    const nDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.0, 0.22), mats.winGlass);
    nDoor.position.set(0, 2.2, -1.95);

    [-2.8, -1.2, 1.2, 2.8].forEach((px) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.2, 10), partyWhite);
        col.position.set(px, 2.8, -0.6); col.castShadow = true;
        netaGroup.add(col);
    });
    const portico = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 2.6), partySaffron);
    portico.position.set(0, 4.95, -1.0); portico.castShadow = true;
    const porticoTrim = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.2, 2.8), mats.gold);
    porticoTrim.position.set(0, 5.28, -1.0);

    const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 0.9, 14), partyWhite);
    domeBase.position.set(0, 8.5, -6.5);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), partySaffron);
    dome.position.set(0, 8.9, -6.5);
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.6, 6), mats.gold);
    finial.position.set(0, 11.4, -6.5);

    [-5.6, 5.6].forEach((fx, idx) => {
        const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 10.5, 6), mats.pole);
        flagPole.position.set(fx, 5.25, -1.4);
        const flagCloth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 0.08), idx === 0 ? partyGreen : partySaffron);
        flagCloth.position.set(fx + (idx === 0 ? 1.2 : -1.2), 9.7, -1.4);
        netaGroup.add(flagPole, flagCloth);
    });

    const bbTex = makeBillboardTexture('POLITICAL NETA HOUSE', 'BC PARTY HQ', '#1d4ed8', '#fef08a');
    const bbBoard = new THREE.Mesh(new THREE.BoxGeometry(11.2, 4.2, 0.3), new THREE.MeshLambertMaterial({ map: bbTex }));
    bbBoard.position.set(0, 9.9, -2.35);
    const bbFrame = new THREE.Mesh(
        new THREE.BoxGeometry(11.65, 4.65, 0.22),
        new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35, metalness: 0.45 })
    );
    bbFrame.position.set(0, 9.9, -2.42);
    const bbLightBar = new THREE.Mesh(
        new THREE.BoxGeometry(10.8, 0.18, 0.45),
        new THREE.MeshBasicMaterial({ color: '#fef08a' })
    );
    bbLightBar.position.set(0, 12.15, -2.18);
    netaGroup.add(bbFrame, bbLightBar);

    const nRing = new THREE.Mesh(
        new THREE.RingGeometry(6.5, 8.0, 24),
        new THREE.MeshBasicMaterial({ color: '#3b82f6', side: THREE.DoubleSide })
    );
    nRing.rotation.x = -Math.PI / 2;
    nRing.position.set(0, 0.14, 3.5);

    const nBeacon = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 2.2, 68, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: '#3b82f6', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
    );
    nBeacon.position.set(0, 34, 3.5);
    nBeacon.visible = false;

    const nSign = makeSignSprite('🏛️ NETA OFFICE (INSTANT BAIL)', '#16a34a', '#ffffff');
    nSign.scale.multiplyScalar(1.4);
    mountSignOnPole(netaGroup, nSign, 0, 13.4, -2.35, 12.1);

    netaGroup.add(nPlinth, nSteps, nCarpet, nBody, nSaffronBand, nGreenBand, nRoof, nDoor, portico, porticoTrim, domeBase, dome, finial, bbBoard, nRing, nBeacon);
    city.add(netaGroup);
    state.buildings.push({ x: nx, z: nz - 6.5, hw: 6.6, hd: 4.8 });

    state.bribeOffices.push({
        key: 'neta',
        name: 'Political Neta Office',
        x: nx, z: nz + 3.5, r: 12.0,
        color: '#22c55e',
        beacon: nBeacon,
        ring: nRing,
        stampingActive: false,
        stampProgress: 0,
        stampDuration: 0
    });

    const bx = BABU_OFFICE_POS.x, bz = BABU_OFFICE_POS.z;
    const babuGroup = new THREE.Group();
    babuGroup.position.set(bx, 0, bz);

    const sandStone = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.72 });
    const heritageTrim = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.65 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#f5f5f4', roughness: 0.55 });

    const bPlinth = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.8, 12.2), mats.darkConc);
    bPlinth.position.set(0, 0.4, -6.8); bPlinth.receiveShadow = true;
    const bSteps = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.42, 1.8), mats.concrete);
    bSteps.position.set(0, 0.21, -0.4);

    const bBody = new THREE.Mesh(new THREE.BoxGeometry(14.2, 7.6, 9.6), sandStone);
    bBody.position.set(0, 4.6, -7.2); bBody.castShadow = true; bBody.receiveShadow = true;
    const bCornice = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.75, 10.2), heritageTrim);
    bCornice.position.set(0, 8.6, -7.2);
    const bMidBelt = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.45, 9.9), heritageTrim);
    bMidBelt.position.set(0, 4.6, -7.2);

    for (let px = -5.5; px <= 5.5; px += 2.2) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.0, 10), pillarMat);
        col.position.set(px, 2.8, -1.6); col.castShadow = true;
        babuGroup.add(col);
    }
    const verandaRoof = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.45, 2.0), heritageTrim);
    verandaRoof.position.set(0, 4.8, -1.8);
    for (let wx = -5.0; wx <= 5.0; wx += 2.5) {
        const winUp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.0, 0.22), mats.winGlass);
        winUp.position.set(wx, 6.4, -2.35);
        babuGroup.add(winUp);
    }
    const bDoor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.2, 0.25), mats.wood);
    bDoor.position.set(0, 2.4, -2.35);

    const pedBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.4, 1.4), sandStone);
    pedBase.position.set(0, 10.1, -2.8);
    const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.28, 16), mats.gold);
    clockRim.rotation.x = Math.PI / 2; clockRim.position.set(0, 10.2, -2.05);
    const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.3, 16), pillarMat);
    clockFace.rotation.x = Math.PI / 2; clockFace.position.set(0, 10.2, -2.02);

    const gBooth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 2.2), sandStone);
    gBooth.position.set(-6.2, 1.3, 9.5);
    const gBoothRoof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 2.6), heritageTrim);
    gBoothRoof.position.set(-6.2, 2.75, 9.5);
    const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.4, 6), mats.pole);
    bPost.position.set(-4.5, 0.7, 9.5);
    const bArmPivot = new THREE.Group();
    bArmPivot.position.set(-4.5, 1.25, 9.5);
    const bArm = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.22, 0.22), mats.hazard);
    bArm.position.set(4.4, 0, 0);
    bArmPivot.add(bArm);

    const bRing = new THREE.Mesh(
        new THREE.RingGeometry(7.0, 8.5, 24),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide })
    );
    bRing.rotation.x = -Math.PI / 2;
    bRing.position.set(0, 0.14, 3.0);

    const bBeacon = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 2.2, 68, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
    );
    bBeacon.position.set(0, 34, 3.0);
    bBeacon.visible = false;

    const bSign = makeSignSprite('🏢 BABU SECRETARIAT (CHEAP FILE STAMP)', '#0284c7', '#ffffff');
    mountSignOnPole(babuGroup, bSign, 0, 12.2, -2.5, 11.1);

    babuGroup.add(bPlinth, bSteps, bBody, bCornice, bMidBelt, verandaRoof, bDoor, pedBase, clockRim, clockFace, gBooth, gBoothRoof, bPost, bArmPivot, bRing, bBeacon);
    city.add(babuGroup);
    state.buildings.push({ x: bx, z: bz - 7.2, hw: 7.4, hd: 5.2 });
    state.buildings.push({ x: bx - 6.2, z: bz + 9.5, hw: 1.3, hd: 1.3 });

    state.bribeOffices.push({
        key: 'babu',
        name: 'Bureaucrat Secretariat',
        x: bx, z: bz + 3.0, r: 12.5,
        color: '#38bdf8',
        beacon: bBeacon,
        ring: bRing,
        armPivot: bArmPivot,
        openTimer: 0,
        stampingActive: false,
        stampProgress: 0,
        stampDuration: 6.0
    });
}

export function spawnOfficeDecorations() {
    for (let i = 0; i < 4; i++) {
        const wx = PARTY_HQ_POS.x + (i - 1.5) * 2.6;
        const wz = PARTY_HQ_POS.z + 2.2 + (i % 2) * 1.4;
        const worker = spawnNpc('ped', wx, wz);
        worker.friendlyTimer = 999;
        worker.isPartyWorker = true;
    }
    spawnVehicle('car', BABU_OFFICE_POS.x - 4.8, BABU_OFFICE_POS.z + 5.2, 0.25, false, '#ffffff');
    spawnVehicle('car', BABU_OFFICE_POS.x + 4.8, BABU_OFFICE_POS.z + 5.2, -0.25, false, '#ffffff');
}

export function tryOfficeBribe() {
    if (state.mode !== 'PLAYING' || !state.player || state.stars <= 0) return false;
    const p = state.player;
    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;

    for (const off of state.bribeOffices) {
        if (dist2D(px, pz, off.x, off.z) < off.r) {
            if (state.stars === 3 && off.key !== 'babu') {
                showToast("📄 At 3★ Wanted, escape to Babu's House!", '#38bdf8');
                return true;
            }
            if (state.stars >= 4 && off.key !== 'neta') {
                showToast("🏛️ At 4★ Wanted, only Neta's House can save you!", '#4ade80');
                return true;
            }
            const fee = state.bribeOfficeFees[off.key];
            if (off.stampingActive) {
                showToast('📄 Protection sequence active! Stay inside the compound!', '#38bdf8');
                return true;
            }
            if (state.cash < fee) {
                if (ui.bribeOfficePill) {
                    ui.bribeOfficePill.textContent = `❌ Not Enough Cash for Bribe! (Need ₹${fee.toLocaleString()})`;
                    ui.bribeOfficePill.classList.add('insufficient');
                }
                showToast('Not Enough Cash for Bribe! Smash cash crates or blend into a rally!', '#ef4444');
                sfx.bulletRicochet();
                return true;
            }

            state.cash -= fee;
            state.stats.bribesPaid++;
            sfx.bribeSuccess();
            off.stampingActive = true;
            off.stampProgress = 0;
            withdrawAllPolice(14.0);

            if (off.key === 'neta') {
                off.stampDuration = 4.0;
                showToast("🏛️ Inside Neta's Bungalow! Neta calling DIG — Police withdrawing...", '#4ade80');
                setNews('BREAKING: Wanted fugitive spotted entering Neta Bungalow; police ordered to stand down!');
            } else {
                off.stampDuration = 6.0;
                showToast("📄 File Submitted at Babu's House! Stay inside 6s while Police withdraw...", '#38bdf8');
                setNews('SECRETARIAT ALERT: Fixer spotted rushing paperwork through Babu Desk #4!');
            }
            return true;
        }
    }
    return false;
}

export function updateBribeOffices(dt) {
    const p = state.player;
    if (!p) return;
    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;

    let activePrompt = '';
    let insufficient = false;
    let activeStampOff = null;

    for (const off of state.bribeOffices) {
        const isTargetOffice = (state.stars === 3 && off.key === 'babu') || (state.stars >= 4 && off.key === 'neta');
        if (off.beacon) {
            off.beacon.visible = isTargetOffice;
            if (isTargetOffice) off.beacon.rotation.y += dt * 1.5;
        }
        if (off.armPivot) {
            if (off.openTimer > 0) off.openTimer = Math.max(0, off.openTimer - dt);
            const targetRot = (off.openTimer > 0 || state.stars === 0) ? -1.25 : 0;
            off.armPivot.rotation.z = lerp(off.armPivot.rotation.z, targetRot, dt * 6);
        }

        const inside = dist2D(px, pz, off.x, off.z) < off.r;

        if (off.stampingActive) {
            activeStampOff = off;
            if (inside && state.stars > 0) {
                off.stampProgress += dt;
                if (off.stampProgress >= off.stampDuration) {
                    off.stampingActive = false;
                    off.stampProgress = 0;
                    off.openTimer = 12.0;
                    clearWantedStars();
                    withdrawAllPolice(14.0);
                    state.bribeOfficeFees[off.key] = Math.round(state.bribeOfficeFees[off.key] * 1.25);
                    sfx.tenderWin();
                    if (off.key === 'neta') {
                        spawnBurst(off.x, 1.5, off.z, '#22c55e', 22, 12, 0.7);
                        spawnComicPopup(px, 3.2, pz, '🏛️ NETA BAILOUT! 0★', '#4ade80');
                        showToast(`🏛️ Neta Cleared All Stars! Next fee: ₹${state.bribeOfficeFees.neta.toLocaleString()}`, '#4ade80');
                        setNews('BREAKING: Charges mysteriously dropped after late-night meeting at Neta Bungalow!');
                        for (let i = 0; i < 4; i++) {
                            const pw = spawnNpc('ped', off.x + rand(-6, 6), off.z + rand(-4, 6));
                            pw.friendlyTimer = 25;
                        }
                    } else {
                        spawnBurst(off.x, 1.5, off.z, '#38bdf8', 22, 12, 0.7);
                        spawnComicPopup(px, 3.2, pz, '📄 FILE STAMPED! 0★', '#38bdf8');
                        showToast(`📄 Babu Stamped File! Wanted Cleared! Next fee: ₹${state.bribeOfficeFees.babu.toLocaleString()}`, '#38bdf8');
                        setNews('BUREAUCRACY WINS: Red-tape stamp clears all criminal files!');
                    }
                }
            } else if (state.stars === 0) {
                off.stampingActive = false;
                off.stampProgress = 0;
            }
        } else if (inside && isTargetOffice) {
            const fee = state.bribeOfficeFees[off.key];
            const label = off.key === 'neta' ? "Bribe Neta (Clear 4★)" : "Bribe Babu (Clear 3★)";
            if (state.cash < fee) {
                activePrompt = `❌ Not Enough Cash! (${label}: ₹${fee.toLocaleString()})`;
                insufficient = true;
            } else {
                activePrompt = `🏛️ [E] ${label} — ₹${fee.toLocaleString()}`;
            }
        }
    }

    if (ui.bribeOfficePill) {
        if (activePrompt) {
            ui.bribeOfficePill.textContent = activePrompt;
            ui.bribeOfficePill.classList.add('visible');
            ui.bribeOfficePill.classList.toggle('insufficient', insufficient);
        } else {
            ui.bribeOfficePill.classList.remove('visible', 'insufficient');
        }
    }

    if (ui.stampProgressWrap) {
        if (activeStampOff) {
            const inside = dist2D(px, pz, activeStampOff.x, activeStampOff.z) < activeStampOff.r;
            const pct = clamp(Math.round((activeStampOff.stampProgress / activeStampOff.stampDuration) * 100), 0, 100);
            ui.stampProgressWrap.classList.add('visible');
            ui.stampProgressTxt.textContent = inside ? '📄 File Getting Stamped...' : '⏸️ Paused — Return to Compound!';
            ui.stampProgressPct.textContent = `${pct}%`;
            ui.stampProgressFill.style.width = `${pct}%`;
        } else {
            ui.stampProgressWrap.classList.remove('visible');
        }
    }
}

