import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { clamp, dist2D, lerpAngle, rand, pick } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, setNews, spawnComicPopup } from '../ui/Notifications.js';
import { makeSignSprite } from '../utils/Textures.js';
import { spawnBurst } from '../systems/Pools.js';
import { buildBuildingSpatialGrid } from '../systems/Collision.js';
import { clearCustomWaypoint } from '../ui/Map.js';
import { createHumanRig } from '../entities/HumanRig.js';
import { spawnVehicle } from '../entities/VehicleManager.js';
import { spawnNpc } from '../npc/NPCManager.js';
import { canStartMission } from '../police/WantedSystem.js';
import { engine, state } from '../core/State.js';

const KABZA_SAVE_KEY = 'dalal_raj_kabza_unlocked_v1';
const WAVE_THRESHOLDS = [8, 42, 78];

function loadUnlockedPlots() {
    try {
        const raw = localStorage.getItem(KABZA_SAVE_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? new Set(arr) : new Set();
    } catch {
        return new Set();
    }
}

function saveUnlockedPlot(plotId) {
    try {
        const set = loadUnlockedPlots();
        set.add(plotId);
        localStorage.setItem(KABZA_SAVE_KEY, JSON.stringify([...set]));
    } catch {
        // Ignore storage quota/privacy mode errors
    }
}

export function buildKabzaPlots(city) {
    const { mats } = engine;
    state.kabzaPlots = [];

    const plotCoords = [
        { id: 0, name: 'East Avenue Vacant Plot', x: 84, z: 28 },
        { id: 1, name: 'Midtown Corner Lot', x: 84, z: -84 },
        { id: 2, name: 'West End Open Plot', x: -84, z: 84 },
        { id: 3, name: 'Dweep Central Plot', x: 685, z: -16, y: 1.55 },
        { id: 4, name: 'Airport Road Plot', x: 712, z: -16, y: 1.55 },
        { id: 5, name: 'Paschim Harbour Plot', x: -625, z: 10, y: 2.1 }
    ];

    // Procedural patchy dirt, gravel & dry-grass ground texture for vacant plots
    const padCanvas = document.createElement('canvas');
    padCanvas.width = 256;
    padCanvas.height = 256;
    const pCtx = padCanvas.getContext('2d');
    pCtx.fillStyle = '#7c6246';
    pCtx.fillRect(0, 0, 256, 256);
    // Subtle organic earth patches
    const patchColors = ['#6b5239', '#8c7050', '#635d3b', '#5e4934', '#947a5b'];
    for (let i = 0; i < 90; i++) {
        pCtx.fillStyle = patchColors[i % patchColors.length];
        pCtx.globalAlpha = 0.28 + (i % 4) * 0.08;
        const px = ((i * 73) % 256);
        const py = ((i * 137) % 256);
        const rx = 10 + (i % 5) * 7;
        const ry = 8 + ((i * 3) % 5) * 6;
        pCtx.beginPath();
        pCtx.ellipse(px, py, rx, ry, (i % 6) * 0.5, 0, Math.PI * 2);
        pCtx.fill();
    }
    // Fine gravel & pebble speckles
    for (let i = 0; i < 420; i++) {
        pCtx.fillStyle = (i % 3 === 0) ? '#a8957c' : ((i % 3 === 1) ? '#4b3b2b' : '#73705a');
        pCtx.globalAlpha = 0.45;
        const gx = ((i * 53 + 17) % 256);
        const gy = ((i * 97 + 31) % 256);
        const sz = 1 + (i % 3);
        pCtx.fillRect(gx, gy, sz, sz);
    }
    pCtx.globalAlpha = 1;
    // Worn dirt footpath hint toward center
    pCtx.strokeStyle = 'rgba(155, 130, 98, 0.32)';
    pCtx.lineWidth = 18;
    pCtx.beginPath();
    pCtx.moveTo(128, 256);
    pCtx.quadraticCurveTo(132, 190, 128, 128);
    pCtx.stroke();

    const dirtTex = new THREE.CanvasTexture(padCanvas);
    dirtTex.wrapS = THREE.RepeatWrapping;
    dirtTex.wrapT = THREE.RepeatWrapping;

    const dirtMat = new THREE.MeshLambertMaterial({ map: dirtTex });
    const curbMat = new THREE.MeshLambertMaterial({ color: '#94a3b8' });
    const brickMat = new THREE.MeshLambertMaterial({ color: '#b91c1c' });
    const brickAltMat = new THREE.MeshLambertMaterial({ color: '#9a3412' });
    const brickUpperMat = new THREE.MeshLambertMaterial({ color: '#dc2626' });
    const capMat = new THREE.MeshLambertMaterial({ color: '#cbd5e1' });
    const crackMat = new THREE.MeshBasicMaterial({ color: '#1e1b18' });
    const debrisMat = new THREE.MeshLambertMaterial({ color: '#7f1d1d' });
    const gateMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });
    const gateGoldMat = new THREE.MeshLambertMaterial({ color: '#facc15' });
    const weedMat = new THREE.MeshLambertMaterial({ color: '#5f7a38' });
    const weedDryMat = new THREE.MeshLambertMaterial({ color: '#7c8b3c' });
    const weedDarkMat = new THREE.MeshLambertMaterial({ color: '#3f5a26' });
    const woodMat = new THREE.MeshLambertMaterial({ color: '#784e28' });
    const sandMat = new THREE.MeshLambertMaterial({ color: '#d4b483' });
    const sackMat = new THREE.MeshLambertMaterial({ color: '#cbd5e1' });
    const sackBandMat = new THREE.MeshLambertMaterial({ color: '#b45309' });
    const rustMat = new THREE.MeshLambertMaterial({ color: '#7c4a32' });
    const rockMat = new THREE.MeshLambertMaterial({ color: '#64748b' });

    const wallDefs = [
        { idx: 0, lx: -5.75, lz: -11.5, len: 11.0, axis: 'x' },
        { idx: 1, lx: 5.75, lz: -11.5, len: 11.0, axis: 'x' },
        { idx: 2, lx: 11.5, lz: -5.75, len: 11.0, axis: 'z' },
        { idx: 3, lx: 11.5, lz: 5.75, len: 11.0, axis: 'z' },
        { idx: 4, lx: 7.0, lz: 11.5, len: 8.5, axis: 'x' },
        { idx: 5, lx: -7.0, lz: 11.5, len: 8.5, axis: 'x' },
        { idx: 6, lx: -11.5, lz: 5.75, len: 11.0, axis: 'z' },
        { idx: 7, lx: -11.5, lz: -5.75, len: 11.0, axis: 'z' }
    ];

    plotCoords.forEach((pc) => {
        const py = pc.y || 0;
        const grp = new THREE.Group();
        grp.position.set(pc.x, py, pc.z);

        const pad = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), dirtMat);
        pad.rotation.x = -Math.PI / 2;
        pad.position.y = 0.04;
        grp.add(pad);

        // Raised concrete curb border around the plot (open at south entrance)
        const curbN = new THREE.Mesh(new THREE.BoxGeometry(26.4, 0.22, 0.45), curbMat);
        curbN.position.set(0, 0.11, -12.9);
        const curbW = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 26.2), curbMat);
        curbW.position.set(-12.9, 0.11, 0);
        const curbE = curbW.clone(); curbE.position.x = 12.9;
        const curbSW = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.22, 0.45), curbMat);
        curbSW.position.set(-8.0, 0.11, 12.9);
        const curbSE = curbSW.clone(); curbSE.position.x = 8.0;
        grp.add(curbN, curbW, curbE, curbSW, curbSE);

        // Vacant-lot boundary stones & weathered notice post (visible before construction)
        const vacantPropsGrp = new THREE.Group();
        [[-12.2, -12.2], [12.2, -12.2], [-12.2, 12.2], [12.2, 12.2]].forEach(([bx, bz]) => {
            const stone = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.72, 0.45), curbMat);
            stone.position.set(bx, 0.36, bz);
            const capTop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.5), brickMat);
            capTop.position.set(bx, 0.76, bz);
            vacantPropsGrp.add(stone, capTop);
        });
        // Small weathered notice sign post near south-west entrance
        const postPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.85, 6), rustMat);
        postPole.position.set(-3.8, 0.92, 11.4);
        const postBoard = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.72, 0.08), woodMat);
        postBoard.position.set(-3.8, 1.62, 11.4);
        postBoard.rotation.y = 0.18;
        const postPlate = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.54, 0.09), gateGoldMat);
        postPlate.position.set(-3.8, 1.62, 11.4);
        postPlate.rotation.y = 0.18;
        // Rusted scrap tin sheet & concrete pipe in back-left corner
        const tinSheet = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.4), rustMat);
        tinSheet.position.set(-8.4, 0.16, -8.2);
        tinSheet.rotation.set(0.08, 0.42, -0.06);
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 2.2, 10), curbMat);
        pipe.rotation.z = Math.PI / 2;
        pipe.rotation.y = 0.35;
        pipe.position.set(-7.6, 0.34, -6.4);
        vacantPropsGrp.add(postPole, postBoard, postPlate, tinSheet, pipe);
        grp.add(vacantPropsGrp);

        // Corner markers & boundary tape (shown during construction)
        const cornersGrp = new THREE.Group();
        [[-12.2, -12.2], [12.2, -12.2], [-12.2, 12.2], [12.2, 12.2]].forEach(([px, pz]) => {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 2.3, 6), mats.hazard);
            post.position.set(px, 1.15, pz);
            cornersGrp.add(post);
        });
        const tapeN = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.14, 0.1), mats.hazard);
        tapeN.position.set(0, 1.4, -12.2);
        const tapeS = tapeN.clone(); tapeS.position.z = 12.2;
        const tapeW = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 24.4), mats.hazard);
        tapeW.position.set(-12.2, 1.4, 0);
        const tapeE = tapeW.clone(); tapeE.position.x = 12.2;
        cornersGrp.add(tapeN, tapeS, tapeW, tapeE);
        grp.add(cornersGrp);

        // Material stacks (detailed cover spots inside plot)
        const brickStackGrp = new THREE.Group();
        brickStackGrp.position.set(-5.5, 0, 4.2);
        const pallet1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 2.0), woodMat);
        pallet1.position.y = 0.07;
        const brickTier1 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.52, 1.75), brickMat);
        brickTier1.position.y = 0.4;
        const brickTier2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 1.55), brickAltMat);
        brickTier2.position.set(-0.1, 0.9, 0);
        const brickTier3 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.36, 1.1), brickUpperMat);
        brickTier3.position.set(-0.35, 1.32, 0.12);
        const looseBrick = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.24), brickMat);
        looseBrick.position.set(1.55, 0.09, 0.65);
        looseBrick.rotation.y = 0.55;
        brickStackGrp.add(pallet1, brickTier1, brickTier2, brickTier3, looseBrick);

        const cementStackGrp = new THREE.Group();
        cementStackGrp.position.set(5.5, 0, -4.0);
        const pallet2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 1.8), woodMat);
        pallet2.position.y = 0.07;
        for (let bi = 0; bi < 4; bi++) {
            const bag = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.26, 0.68), sackMat);
            bag.position.set((bi % 2 === 0 ? -0.52 : 0.52), 0.27 + Math.floor(bi / 2) * 0.27, 0.28);
            bag.rotation.y = (bi % 2 === 0 ? 0.05 : -0.06);
            const band = new THREE.Mesh(new THREE.BoxGeometry(1.07, 0.08, 0.32), sackBandMat);
            band.position.copy(bag.position);
            cementStackGrp.add(bag, band);
        }
        const sandHeap = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.95, 9), sandMat);
        sandHeap.position.set(0.3, 0.47, -1.15);
        cementStackGrp.add(pallet2, sandHeap);
        grp.add(brickStackGrp, cementStackGrp);

        const ring = new THREE.Group();
        const outerRing = new THREE.Mesh(
            new THREE.RingGeometry(8.9, 9.8, 32),
            new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
        );
        outerRing.rotation.x = -Math.PI / 2;
        outerRing.position.y = 0.1;
        const innerRing = new THREE.Mesh(
            new THREE.RingGeometry(7.9, 8.25, 32),
            new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
        );
        innerRing.rotation.x = -Math.PI / 2;
        innerRing.position.y = 0.09;
        ring.add(outerRing, innerRing);
        grp.add(ring);

        // Organic wild grass tufts, thorny bushes & scattered rubble
        const weedsGrp = new THREE.Group();
        const weedSpots = [
            [-9.5, -3.2, 1.15], [-9.2, 2.8, 0.95], [-8.8, 8.4, 1.25], [-4.2, -9.2, 1.05],
            [2.4, -9.5, 1.2], [8.8, -8.5, 1.1], [9.4, -1.2, 0.9], [9.1, 4.8, 1.25],
            [7.8, 8.9, 1.0], [-2.5, 8.6, 0.85], [3.6, 7.8, 0.95], [-6.8, -1.5, 0.8],
            [1.8, 2.2, 0.75], [-1.9, -4.8, 0.85]
        ];
        const weedMats = [weedMat, weedDryMat, weedDarkMat];
        weedSpots.forEach(([wx, wz, sc], wi) => {
            const clump = new THREE.Group();
            clump.position.set(wx, 0.04, wz);
            for (let t = 0; t < 3; t++) {
                const blade = new THREE.Mesh(
                    new THREE.ConeGeometry(0.32 * sc, (0.75 + (t % 2) * 0.35) * sc, 5),
                    weedMats[(wi + t) % weedMats.length]
                );
                blade.position.set((t - 1) * 0.26 * sc, 0.38 * sc, ((t % 2) - 0.5) * 0.24 * sc);
                blade.rotation.z = (t - 1) * 0.22;
                blade.rotation.x = ((wi + t) % 2 === 0 ? 0.14 : -0.14);
                clump.add(blade);
            }
            if (wi % 3 === 0) {
                const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48 * sc, 0), weedMats[wi % 2]);
                bush.position.set(0, 0.36 * sc, 0);
                bush.scale.set(1.2, 0.78, 1.1);
                clump.add(bush);
            }
            weedsGrp.add(clump);
        });
        // Scattered concrete rubble & rocks
        [[-10.1, 5.5, 0.32], [10.2, -6.2, 0.28], [6.4, 9.6, 0.36], [-5.2, -10.0, 0.26], [3.2, -6.8, 0.24]].forEach(([rx, rz, rs], ri) => {
            const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
            rock.position.set(rx, rs * 0.55, rz);
            rock.rotation.set(ri * 0.7, ri * 1.1, 0.3);
            rock.scale.set(1.3, 0.7, 1.0);
            weedsGrp.add(rock);
        });
        grp.add(weedsGrp);

        // Stage 2: Perimeter foundation plinth + corner pillars
        const foundationGrp = new THREE.Group();
        const foundSegs = [];
        wallDefs.forEach((wd) => {
            const w = wd.axis === 'x' ? wd.len : 0.72;
            const d = wd.axis === 'z' ? wd.len : 0.72;
            const fMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.36, d), mats.concrete);
            fMesh.position.set(wd.lx, 0.18, wd.lz);
            fMesh.visible = false;
            foundationGrp.add(fMesh);
            foundSegs.push(fMesh);
        });
        [[-11.5, -11.5], [11.5, -11.5], [-11.5, 11.5], [11.5, 11.5]].forEach(([cx, cz]) => {
            const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.2, 0.9), mats.concrete);
            pillar.position.set(cx, 1.6, cz);
            foundationGrp.add(pillar);
        });
        foundationGrp.visible = false;
        grp.add(foundationGrp);

        // Stage 3-5: 8 Destructible brick wall sections
        const wallSections = wallDefs.map((wd) => {
            const secGrp = new THREE.Group();
            secGrp.position.set(wd.lx, 0, wd.lz);

            const w = wd.axis === 'x' ? wd.len : 0.55;
            const d = wd.axis === 'z' ? wd.len : 0.55;

            const brickLowMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 1.35, d), brickMat);
            brickLowMesh.position.y = 0.36 + 0.675;
            brickLowMesh.visible = false;

            const brickHighGroup = new THREE.Group();
            const upper = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), brickUpperMat);
            upper.position.y = 0.36 + 1.35 + 0.7;
            const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.16, d + 0.12), capMat);
            cap.position.y = 0.36 + 2.83;
            brickHighGroup.add(upper, cap);
            brickHighGroup.visible = false;

            const crackW = wd.axis === 'x' ? wd.len * 0.55 : 0.62;
            const crackD = wd.axis === 'z' ? wd.len * 0.55 : 0.62;
            const crackMesh = new THREE.Mesh(new THREE.BoxGeometry(crackW, 1.1, crackD), crackMat);
            crackMesh.position.y = 1.45;
            crackMesh.rotation.z = wd.axis === 'x' ? 0.14 : 0;
            crackMesh.rotation.x = wd.axis === 'z' ? 0.14 : 0;
            crackMesh.visible = false;

            const debrisMesh = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.38, d * 1.4), debrisMat);
            debrisMesh.position.y = 0.22;
            debrisMesh.visible = false;

            secGrp.add(brickLowMesh, brickHighGroup, crackMesh, debrisMesh);
            grp.add(secGrp);

            return {
                idx: wd.idx,
                lx: wd.lx,
                lz: wd.lz,
                wx: pc.x + wd.lx,
                wz: pc.z + wd.lz,
                wy: py,
                len: wd.len,
                axis: wd.axis,
                grp: secGrp,
                brickLowMesh,
                brickHighGroup,
                crackMesh,
                debrisMesh,
                hp: 100,
                maxHp: 100,
                destroyed: false,
                builtStage: 0
            };
        });

        // Stage 6: Entrance gate on South side (z = +11.5, x = 0)
        const gateGrp = new THREE.Group();
        gateGrp.position.set(0, 0, 11.5);
        const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.8, 0.95), mats.concrete);
        pillarL.position.set(-2.6, 1.9, 0);
        const pillarR = pillarL.clone();
        pillarR.position.x = 2.6;
        const arch = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.55, 0.9), brickMat);
        arch.position.set(0, 3.9, 0);
        const gateLeft = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.5, 0.18), gateMat);
        gateLeft.position.set(-1.1, 1.35, 0);
        const gateRight = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.5, 0.18), gateMat);
        gateRight.position.set(1.1, 1.35, 0);
        const gateTrim = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.18, 0.24), gateGoldMat);
        gateTrim.position.set(0, 1.85, 0);
        const ownedBanner = makeSignSprite('🏠 KABZA SECURED — PRIVATE PROPERTY', '#16a34a', '#ffffff');
        ownedBanner.position.set(0, 5.2, 0);
        gateGrp.add(pillarL, pillarR, arch, gateLeft, gateRight, gateTrim, ownedBanner);
        gateGrp.visible = false;
        grp.add(gateGrp);

        const sign = makeSignSprite('🏚️ VACANT PLOT (ZAMEEN KABZA)', '#ca8a04', '#0f172a');
        sign.position.set(0, 5.4, 0);
        grp.add(sign);

        city.add(grp);

        const isUnlocked = false;
        const plot = {
            ...pc,
            y: py,
            r: 14.5,
            grp,
            ring,
            sign,
            vacantPropsGrp,
            cornersGrp,
            weedsGrp,
            foundationGrp,
            foundSegs,
            wallSections,
            gateGrp,
            gateLeft,
            gateRight,
            ownedBanner,
            unlocked: isUnlocked
        };

        if (isUnlocked) {
            setKabzaPlotStageVisuals(plot, 100);
            state.buildings.push({ x: plot.x, z: plot.z, hw: 11.6, hd: 11.6 });
        } else {
            setKabzaPlotStageVisuals(plot, 0);
        }

        state.kabzaPlots.push(plot);
    });
}

export function getKabzaWallIntegrity(plot) {
    if (!plot || !plot.wallSections || !plot.wallSections.length) return 100;
    let sum = 0;
    let maxSum = 0;
    for (const s of plot.wallSections) {
        sum += Math.max(0, s.hp);
        maxSum += s.maxHp;
    }
    return maxSum > 0 ? Math.round((sum / maxSum) * 100) : 100;
}

function updateSectionVisuals(sec) {
    if (sec.destroyed) {
        sec.brickLowMesh.visible = false;
        sec.brickHighGroup.visible = false;
        sec.crackMesh.visible = false;
        sec.debrisMesh.visible = true;
        return;
    }
    sec.debrisMesh.visible = false;
    sec.brickLowMesh.visible = sec.builtStage >= 1;
    sec.brickHighGroup.visible = sec.builtStage >= 2;
    sec.crackMesh.visible = sec.builtStage >= 1 && sec.hp < sec.maxHp * 0.65;
}

export function setKabzaPlotStageVisuals(plot, progPct) {
    if (!plot) return;

    plot.weedsGrp.visible = progPct < 20;
    if (plot.weedsGrp.visible) {
        plot.weedsGrp.scale.setScalar(Math.max(0.15, 1 - progPct / 20));
    }

    plot.cornersGrp.visible = progPct >= 2 && progPct < 95;

    // Stage 2: Foundation segments (15% -> 30%)
    plot.foundationGrp.visible = progPct >= 15;
    if (plot.foundationGrp.visible) {
        const fCount = plot.foundSegs.length;
        const fRatio = clamp((progPct - 15) / 15, 0, 1);
        const activeF = Math.ceil(fRatio * fCount);
        for (let i = 0; i < fCount; i++) {
            plot.foundSegs[i].visible = i < activeF;
        }
    }

    // Stage 3-5: Wall sections (30% -> 90%)
    const nSec = plot.wallSections.length;
    for (let i = 0; i < nSec; i++) {
        const sec = plot.wallSections[i];
        const lowThreshold = 30 + (i / nSec) * 30;   // 30%..60%
        const highThreshold = 60 + (i / nSec) * 30;  // 60%..90%
        if (progPct >= highThreshold) sec.builtStage = 2;
        else if (progPct >= lowThreshold) sec.builtStage = 1;
        else sec.builtStage = 0;
        updateSectionVisuals(sec);
    }

    // Stage 6: Entrance gate (90% -> 100%)
    plot.gateGrp.visible = progPct >= 90;
    if (plot.gateGrp.visible) {
        const gRatio = clamp((progPct - 90) / 10, 0, 1);
        plot.gateGrp.scale.y = Math.max(0.2, gRatio);
        const openAngle = (1 - gRatio) * 1.1;
        plot.gateLeft.rotation.y = openAngle;
        plot.gateRight.rotation.y = -openAngle;
        plot.ownedBanner.visible = progPct >= 99.5;
    }

    plot.ring.visible = !plot.unlocked && progPct < 5;
    if (plot.vacantPropsGrp) plot.vacantPropsGrp.visible = !plot.unlocked && progPct < 5;
    const isMissionActiveOnPlot = !!(state.kabza && state.kabza.plot === plot);
    if (plot.sign) plot.sign.visible = !isMissionActiveOnPlot && progPct < 90 && !plot.unlocked;
}

function resetPlotWalls(plot) {
    if (!plot) return;
    for (const sec of plot.wallSections) {
        sec.hp = sec.maxHp;
        sec.destroyed = false;
        sec.builtStage = 0;
        updateSectionVisuals(sec);
    }
    setKabzaPlotStageVisuals(plot, 0);
}

export function resetKabzaPlots() {
    if (!state.kabzaPlots) return;
    for (const plot of state.kabzaPlots) {
        plot.unlocked = false;
        resetPlotWalls(plot);
    }
    if (state.buildings) {
        for (let i = state.buildings.length - 1; i >= 0; i--) {
            if (state.buildings[i].isKabzaBuilding) state.buildings.splice(i, 1);
        }
        buildBuildingSpatialGrid();
    }
}

export function damageKabzaWallSection(sec, dmg, hitX, hitZ) {
    const k = state.kabza;
    if (!k || !sec || sec.destroyed || sec.builtStage === 0) return false;
    sec.hp = Math.max(0, sec.hp - dmg);
    const sx = hitX ?? sec.wx;
    const sz = hitZ ?? sec.wz;
    spawnBurst(sx, (sec.wy || 0) + 1.3, sz, '#b91c1c', 4, 5.5, 0.3);

    if (sec.hp <= 0 && !sec.destroyed) {
        sec.destroyed = true;
        sfx.crash(true);
        spawnBurst(sec.wx, (sec.wy || 0) + 1.4, sec.wz, '#7f1d1d', 12, 9, 0.55);
        spawnComicPopup(sec.wx, (sec.wy || 0) + 2.8, sec.wz, '🧱 DEEWAR TOOT GAYI!', '#ef4444');
        rajuSay(k, 'Saala, meri banayi deewar tod di! Jaldi maaro inko!', true);
    }
    updateSectionVisuals(sec);
    return true;
}

export function damageRajuMistri(dmg, hitX, hitZ) {
    const k = state.kabza;
    if (!k || !k.raju || k.raju.hp <= 0) return;
    const r = k.raju;
    r.hp = Math.max(0, r.hp - dmg);
    r.hurtFlash = 0.25;
    spawnBurst(hitX ?? r.x, (r.y || 0) + 1.3, hitZ ?? r.z, '#ef4444', 5, 6, 0.28);
    if (Math.random() < 0.45) {
        rajuSay(k, pick([
            'Arey bhaiya bachao! Mistri ko maar rahe hain!',
            'Goli baad mein chalana, pehle deewar khadi hone do!',
            'Haaye daiya! Mere ko goli lag rahi hai!'
        ]));
    }
}

function rajuSay(k, line, toastAlso = false) {
    if (!k || !k.raju) return;
    const now = state.time || 0;
    if (now - (k.raju.lastLineAt || -99) < 2.2 && !toastAlso) return;
    k.raju.lastLineAt = now;
    spawnComicPopup(k.raju.x, (k.raju.y || 0) + 2.9, k.raju.z, line, '#fde047');
    if (toastAlso) showToast(`👷 Raju Mistri: "${line}"`, '#facc15');
}

function createRajuMistri(plot) {
    const { scene } = engine;
    const rig = createHumanRig({
        shirt: '#f97316',
        pants: '#334155',
        vest: '#facc15',
        hat: '#eab308',
        mustache: true,
        role: 'raju'
    });

    // Overhead 3D HP bar above Raju's helmet
    const barBg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.15, 0.16),
        new THREE.MeshBasicMaterial({ color: '#0f172a', side: THREE.DoubleSide })
    );
    barBg.position.set(0, 2.38, 0);
    const barFill = new THREE.Mesh(
        new THREE.PlaneGeometry(1.08, 0.11),
        new THREE.MeshBasicMaterial({ color: '#22c55e', side: THREE.DoubleSide })
    );
    barFill.position.set(0, 2.38, 0.01);
    rig.root.add(barBg, barFill);

    const startX = plot.x + 13.5;
    const startZ = plot.z + 13.5;
    const py = plot.y || 0;
    rig.root.position.set(startX, py, startZ);
    scene.add(rig.root);

    return {
        rig,
        barBg,
        barFill,
        x: startX,
        y: py,
        z: startZ,
        yaw: Math.PI * 0.75,
        hp: 120,
        maxHp: 120,
        walkPhase: 0,
        workPhase: 0,
        hurtFlash: 0,
        lastLineAt: -10,
        coverX: plot.x - 4.5,
        coverZ: plot.z + 3.2
    };
}

function spawnMistriCoverStructures(plot) {
    const { scene, mats } = engine;
    const brickMat = new THREE.MeshLambertMaterial({ color: '#b91c1c' });
    const defs = [
        { lx: -4.2, lz: -5.2, w: 2.8, h: 1.35, d: 1.0, mat: brickMat, trim: mats.hazard },
        { lx: 4.4, lz: -5.0, w: 2.6, h: 1.3, d: 1.0, mat: mats.concrete, trim: mats.wood },
        { lx: -4.6, lz: 4.8, w: 2.8, h: 1.4, d: 0.85, mat: mats.darkConc, trim: mats.hazard },
        { lx: 4.6, lz: 4.8, w: 2.8, h: 1.4, d: 0.85, mat: mats.concrete, trim: mats.rebar }
    ];
    const py = plot.y || 0;
    const props = defs.map((df) => {
        const grp = new THREE.Group();
        const wx = plot.x + df.lx;
        const wz = plot.z + df.lz;
        grp.position.set(wx, py, wz);

        const block = new THREE.Mesh(new THREE.BoxGeometry(df.w, df.h, df.d), df.mat);
        block.position.y = df.h * 0.5;
        const topTrim = new THREE.Mesh(new THREE.BoxGeometry(df.w + 0.12, 0.16, df.d + 0.12), df.trim);
        topTrim.position.y = df.h + 0.08;
        grp.add(block, topTrim);
        scene.add(grp);

        return {
            grp,
            x: wx,
            y: py,
            z: wz,
            hw: df.w * 0.5 + 0.2,
            hd: df.d * 0.5 + 0.2
        };
    });

    // Concrete mixer machine (acts as solid bullet cover + spins while Raju builds)
    const mx = plot.x;
    const mz = plot.z + 1.6;
    const mixerGrp = new THREE.Group();
    mixerGrp.position.set(mx, py, mz);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 1.4), mats.pole);
    chassis.position.y = 0.42;
    const motorBox = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 0.85), mats.darkConc);
    motorBox.position.set(-0.75, 0.88, 0);
    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.22, 10);
    wheelGeo.rotateX(Math.PI / 2);
    [[-0.75, -0.78], [0.75, -0.78], [-0.75, 0.78], [0.75, 0.78]].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(wheelGeo, mats.tire);
        w.position.set(wx, 0.38, wz);
        mixerGrp.add(w);
    });

    const drumPivot = new THREE.Group();
    drumPivot.position.set(0.35, 1.18, 0);
    drumPivot.rotation.z = -0.45;
    const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 1.05, 12), mats.cone);
    const drumMouth = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 0.42, 12), mats.hazard);
    drumMouth.position.y = 0.72;
    const mortarInside = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 10), mats.concrete);
    mortarInside.position.y = 0.82;
    drumPivot.add(drumBody, drumMouth, mortarInside);

    const handWheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 6, 12), mats.hazard);
    handWheel.position.set(-0.15, 1.15, 0.78);
    mixerGrp.add(chassis, motorBox, drumPivot, handWheel);
    scene.add(mixerGrp);

    props.push({
        grp: mixerGrp,
        drum: drumPivot,
        x: mx,
        y: py,
        z: mz,
        hw: 1.35,
        hd: 1.05
    });

    return props;
}

export function startKabzaMission(plot) {
    if (!plot || plot.unlocked || state.kabza) return;
    if (!canStartMission(true)) return;
    if (state._kabzaFailMoveTimer) {
        clearTimeout(state._kabzaFailMoveTimer);
        state._kabzaFailMoveTimer = null;
    }
    state.lastKabzaPlot = plot;
    resetPlotWalls(plot);

    const raju = createRajuMistri(plot);
    const coverProps = spawnMistriCoverStructures(plot);
    state.kabza = {
        plot,
        raju,
        coverProps,
        progress: 0,
        wave: 0,
        waveActive: false,
        bulldozer: null,
        enemiesTotal: 0,
        enemiesKilled: 0,
        waveBannerCd: 0
    };
    if (plot.sign) plot.sign.visible = false;
    if (ui.kabzaPromptPill) ui.kabzaPromptPill.classList.remove('visible');

    sfx.tenderWin();
    rajuSay(state.kabza, 'Bhai, zameen toh kabza kar lenge, bas mujhe zinda rehne dena!', true);
    setNews('BREAKING: Lone contractor Raju Mistri begins illegal boundary wall construction on vacant plot!');
}

function getSafeSpawnPoint(plot, ang, minD = 34, maxD = 45) {
    const px = state.player ? (state.player.vehicle ? state.player.vehicle.x : state.player.x) : plot.x;
    const pz = state.player ? (state.player.vehicle ? state.player.vehicle.z : state.player.z) : plot.z;
    for (let attempt = 0; attempt < 6; attempt++) {
        const a = ang + attempt * 0.65;
        const d = rand(minD, maxD);
        const sx = plot.x + Math.cos(a) * d;
        const sz = plot.z + Math.sin(a) * d;
        if (dist2D(sx, sz, px, pz) > 18) return { x: sx, z: sz };
    }
    return { x: plot.x + Math.cos(ang) * maxD, z: plot.z + Math.sin(ang) * maxD };
}

function spawnKabzaAttacker(k, sx, sz, opts = {}) {
    const n = spawnNpc('goon', sx, sz);
    n.isKabzaEnemy = true;
    n.kabzaPlot = k.plot;
    n.kabzaWave = k.wave;
    n.kabzaRole = opts.role || 'player'; // 'player' | 'raju' | 'saboteur'
    n.hasGun = !!opts.hasGun;
    n.hp = opts.hp || 75;
    n.maxHp = n.hp;
    n.state = 'FIGHT';
    n.approachAngle = opts.approachAngle ?? rand(-Math.PI, Math.PI);
    n.combatCircleDir = Math.random() < 0.5 ? 1 : -1;
    if (n.rig && n.rig.gunMesh) n.rig.gunMesh.visible = n.hasGun;
    if (n.rig && n.rig.lathiMesh) n.rig.lathiMesh.visible = !n.hasGun;
    return n;
}

function spawnKabzaRideVehicle(k, kind, sx, sz, passengers = 1, hasGun = false) {
    const yaw = Math.atan2(k.plot.x - sx, k.plot.z - sz);
    const v = spawnVehicle(kind, sx, sz, yaw, false);
    if (!v) return null;
    v.isKabzaVehicle = true;
    v.driver = 'KABZA_GOON';
    v.kabzaPlot = k.plot;
    v.kabzaPassengers = passengers;
    v.kabzaHasGun = hasGun;
    v.kabzaWave = k.wave;
    v.dismounted = false;
    return v;
}

function spawnKabzaWave(k, waveNum) {
    k.wave = waveNum;
    k.waveActive = true;
    const baseAng = rand(0, Math.PI * 2);

    if (waveNum === 1) {
        // Wave 1 (0-42%): 3 local goons, 1 on bike + 2 on foot, melee
        const pBike = getSafeSpawnPoint(k.plot, baseAng, 36, 44);
        spawnKabzaRideVehicle(k, 'bike', pBike.x, pBike.z, 1, false);
        for (let i = 0; i < 2; i++) {
            const pt = getSafeSpawnPoint(k.plot, baseAng + (i + 1) * 1.8, 28, 36);
            spawnKabzaAttacker(k, pt.x, pt.z, { role: i === 0 ? 'player' : 'raju', hasGun: false, hp: 75 });
        }
        showToast('⚠️ WAVE 1/3: Local goons arriving on bike & foot!', '#f87171');
    } else if (waveNum === 2) {
        // Wave 2 (42-78%): Armed rival gang (SUV + bike + 2 on foot with saboteur)
        const pSuv = getSafeSpawnPoint(k.plot, baseAng, 38, 46);
        spawnKabzaRideVehicle(k, 'suv', pSuv.x, pSuv.z, 2, true);
        const pBike = getSafeSpawnPoint(k.plot, baseAng + 2.2, 36, 44);
        spawnKabzaRideVehicle(k, 'bike', pBike.x, pBike.z, 1, true);
        for (let i = 0; i < 2; i++) {
            const pt = getSafeSpawnPoint(k.plot, baseAng + 3.6 + i * 1.1, 30, 38);
            spawnKabzaAttacker(k, pt.x, pt.z, { role: i === 0 ? 'saboteur' : 'raju', hasGun: true, hp: 100 });
        }
        rajuSay(k, 'Goli baad mein chalana, pehle deewar khadi hone do!', true);
        showToast('🔫 WAVE 2/3: Armed rival gang in SUV & bike attacking the wall!', '#f87171');
    } else if (waveNum === 3) {
        // Wave 3 (78-100%): Final Bulldozer & Heavy Assault (JCB + 4 armed attackers)
        const pDozer = getSafeSpawnPoint(k.plot, baseAng, 40, 48);
        const dYaw = Math.atan2(k.plot.x - pDozer.x, k.plot.z - pDozer.z);
        const jcb = spawnVehicle('jcb', pDozer.x, pDozer.z, dYaw, false);
        if (jcb) {
            jcb.isKabzaVehicle = true;
            jcb.isKabzaBulldozer = true;
            jcb.driver = 'KABZA_BULLDOZER';
            jcb.hp = 260;
            jcb.maxHp = 260;
            jcb.ramCd = 0;
            jcb.kabzaPlot = k.plot;
            k.bulldozer = jcb;
        }
        for (let i = 0; i < 4; i++) {
            const pt = getSafeSpawnPoint(k.plot, baseAng + (i - 1.5) * 0.85, 32, 42);
            const role = i === 0 ? 'saboteur' : (i === 1 ? 'raju' : 'player');
            spawnKabzaAttacker(k, pt.x, pt.z, { role, hasGun: true, hp: 120, approachAngle: i * 1.1 });
        }
        rajuSay(k, 'Bhai, bulldozer aa raha hai! Aakhri hamla hai, sabko thok do!', true);
        showToast('🚜 WAVE 3/3: FINAL ASSAULT — Bulldozer & Armed Escorts incoming!', '#ef4444');
    }
}

function countActiveKabzaEnemies(k) {
    let count = 0;
    for (const n of state.npcs) {
        if (n.isKabzaEnemy && n.state !== 'DOWN' && n.hp > 0) count++;
    }
    for (const v of state.vehicles) {
        if (v.isKabzaVehicle && !v.dismounted && !v.isKabzaBulldozer && v.hp > 0) {
            count += v.kabzaPassengers || 1;
        }
    }
    if (k.bulldozer && k.bulldozer.hp > 0) count += 1;
    return count;
}

export function finishKabzaMission(success, reason) {
    const { scene } = engine;
    const k = state.kabza;
    if (!k) return;
    state.kabza = null;
    state.mapOpen = false;
    clearCustomWaypoint();
    if (ui.fullMapOverlay) ui.fullMapOverlay.classList.remove('visible');
    if (ui.kabzaHud) ui.kabzaHud.classList.remove('visible');
    if (ui.kabzaPromptPill) ui.kabzaPromptPill.classList.remove('visible');

    // Clean up all spawned enemies
    for (let i = state.npcs.length - 1; i >= 0; i--) {
        const n = state.npcs[i];
        if (n.isKabzaEnemy) {
            if (n.rig && n.rig.root) scene.remove(n.rig.root);
            state.npcs.splice(i, 1);
        }
    }

    // Clean up all spawned Kabza vehicles (bikes, SUVs, bulldozer)
    for (let i = state.vehicles.length - 1; i >= 0; i--) {
        const v = state.vehicles[i];
        if (v.isKabzaVehicle) {
            if (state.player && state.player.vehicle === v) {
                state.player.vehicle = null;
            }
            if (v.root) scene.remove(v.root);
            state.vehicles.splice(i, 1);
        }
    }

    // Clean up Raju Mistri & construction cover structures
    if (k.coverProps) {
        for (const cp of k.coverProps) {
            if (cp.grp) scene.remove(cp.grp);
        }
    }
    if (k.raju && k.raju.rig && k.raju.rig.root) {
        if (success) {
            // Brief celebration popup at site before removing mission worker
            spawnComicPopup(k.raju.x, (k.raju.y || 0) + 3.0, k.raju.z, 'Bas bhai, ab koi is zameen pe pair bhi nahi rakh sakta!', '#4ade80');
        }
        scene.remove(k.raju.rig.root);
    }

    if (success) {
        k.plot.unlocked = true;
        setKabzaPlotStageVisuals(k.plot, 100);
        state.buildings.push({ x: k.plot.x, z: k.plot.z, hw: 11.6, hd: 11.6, isKabzaBuilding: true });
        buildBuildingSpatialGrid();

        const reward = 10000;
        state.cash += reward;
        state.stats.cashCollected += reward;
        state.influence = clamp(state.influence + 22, 0, 100);
        sfx.tenderWin();
        spawnBurst(k.plot.x, (k.plot.y || 0) + 3.0, k.plot.z, '#4ade80', 24, 12, 0.8);
        setNews('KABZA COMPLETE: Raju Mistri finishes fortress boundary wall & gate under heavy gunfire!');

        if (ui.kabzaResultModal) {
            ui.kabzaResultTitle.textContent = '🧱 ZAMEEN PE KABZA COMPLETE!';
            ui.kabzaResultTitle.style.color = '#4ade80';
            ui.kabzaResultDesc.textContent = `Raju Mistri: "Bas bhai, ab koi is zameen pe pair bhi nahi rakh sakta!" +₹${reward.toLocaleString()} Cash & +22% Influence!`;
            ui.kabzaRetryBtn.style.display = 'none';
            ui.kabzaResultModal.classList.add('visible');
        }
    } else {
        resetPlotWalls(k.plot);
        sfx.wasted();
        setNews('KABZA FOILED: Rival gang & bulldozer flattened the boundary wall!');
        if (ui.kabzaResultModal) {
            ui.kabzaResultTitle.textContent = '💥 KABZA FAILED!';
            ui.kabzaResultTitle.style.color = '#ef4444';
            ui.kabzaResultDesc.textContent = reason || 'Bhai, zameen haath se nikal gayi! Try again and protect Raju!';
            if (ui.kabzaRetryBtn) ui.kabzaRetryBtn.style.display = 'none';
            ui.kabzaResultModal.classList.add('visible');
        }
        const failedPlotX = k.plot.x;
        const failedPlotZ = k.plot.z;
        if (state._kabzaFailMoveTimer) clearTimeout(state._kabzaFailMoveTimer);
        state._kabzaFailMoveTimer = setTimeout(() => {
            state._kabzaFailMoveTimer = null;
            if (!state.player || state.mode !== 'PLAYING' || state.kabza) return;
            const p = state.player;
            const respawnSpots = [
                { x: 0, z: 20 },
                { x: 112, z: 0 },
                { x: -112, z: 0 },
                { x: 0, z: -112 }
            ];
            const spot = respawnSpots.find(s => dist2D(s.x, s.z, failedPlotX, failedPlotZ) > 65) || { x: 0, z: 20 };
            p.x = spot.x;
            p.y = 0;
            p.z = spot.z;
            p.vx = 0;
            p.vy = 0;
            p.vz = 0;
            if (p.vehicle) {
                p.vehicle.x = spot.x;
                p.vehicle.y = 0;
                p.vehicle.z = spot.z;
                p.vehicle.vx = 0;
                p.vehicle.vy = 0;
                p.vehicle.vz = 0;
                if (p.vehicle.root) p.vehicle.root.position.set(spot.x, 0, spot.z);
            } else if (p.rig && p.rig.root) {
                p.rig.root.position.set(spot.x, 0, spot.z);
            }
        }, 2200);
    }
}

export function tryStartKabza() {
    if (state.mode !== 'PLAYING' || !state.player || state.kabza) return false;
    const p = state.player;
    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;
    for (const pl of state.kabzaPlots) {
        if (!pl.unlocked && dist2D(px, pz, pl.x, pl.z) < pl.r) {
            startKabzaMission(pl);
            return true;
        }
    }
    return false;
}

function pickRajuCoverSpot(k) {
    const plot = k.plot;
    // Find threat centroid (nearest living enemy or bulldozer)
    let threatX = plot.x, threatZ = plot.z + 20, bestD = Infinity;
    if (k.bulldozer && k.bulldozer.hp > 0) {
        threatX = k.bulldozer.x;
        threatZ = k.bulldozer.z;
        bestD = dist2D(k.raju.x, k.raju.z, threatX, threatZ);
    }
    for (const n of state.npcs) {
        if (!n.isKabzaEnemy || n.state === 'DOWN' || n.hp <= 0) continue;
        const d = dist2D(k.raju.x, k.raju.z, n.x, n.z);
        if (d < bestD) { bestD = d; threatX = n.x; threatZ = n.z; }
    }

    // Prefer hiding inside behind an intact built wall section farthest from threat
    let bestSpot = { x: plot.x - 4.5, z: plot.z + 3.0 };
    let bestScore = -Infinity;
    for (const sec of plot.wallSections) {
        if (sec.destroyed || sec.builtStage === 0) continue;
        // 2m inside the wall section toward plot center
        const cx = sec.wx + Math.sign(plot.x - sec.wx) * 2.2;
        const cz = sec.wz + Math.sign(plot.z - sec.wz) * 2.2;
        const score = dist2D(cx, cz, threatX, threatZ) + (sec.hp / sec.maxHp) * 5;
        if (score > bestScore) {
            bestScore = score;
            bestSpot = { x: cx, z: cz };
        }
    }
    if (bestScore === -Infinity && k.coverProps && k.coverProps.length) {
        // Hide on the safe side of Mistri's construction cover structures opposite the threat
        for (const cp of k.coverProps) {
            const angAway = Math.atan2(cp.x - threatX, cp.z - threatZ);
            const cx = cp.x + Math.sin(angAway) * 1.35;
            const cz = cp.z + Math.cos(angAway) * 1.35;
            const score = dist2D(cx, cz, threatX, threatZ);
            if (score > bestScore) {
                bestScore = score;
                bestSpot = { x: cx, z: cz };
            }
        }
    }
    if (bestScore === -Infinity) {
        // Fallback to material stacks away from threat
        const s1 = { x: plot.x - 5.5, z: plot.z + 4.2 };
        const s2 = { x: plot.x + 5.5, z: plot.z - 4.0 };
        bestSpot = dist2D(s1.x, s1.z, threatX, threatZ) >= dist2D(s2.x, s2.z, threatX, threatZ) ? s1 : s2;
    }
    return bestSpot;
}

function updateRajuMistri(k, dt, underThreat) {
    const r = k.raju;
    const plot = k.plot;
    if (!r || r.hp <= 0) return;

    let targetX = r.x;
    let targetZ = r.z;
    let moveSpd = 0;

    if (underThreat) {
        const cov = pickRajuCoverSpot(k);
        targetX = cov.x;
        targetZ = cov.z;
        const dCov = dist2D(r.x, r.z, targetX, targetZ);

        // Dodge away from any close enemy or incoming bulldozer
        for (const n of state.npcs) {
            if (n.isKabzaEnemy && n.state !== 'DOWN' && n.hp > 0 && dist2D(r.x, r.z, n.x, n.z) < 4.0) {
                const angAway = Math.atan2(r.x - n.x, r.z - n.z);
                targetX = clamp(r.x + Math.sin(angAway) * 5.0, plot.x - 9.5, plot.x + 9.5);
                targetZ = clamp(r.z + Math.cos(angAway) * 5.0, plot.z - 9.5, plot.z + 9.5);
            }
        }
        if (k.bulldozer && k.bulldozer.hp > 0 && dist2D(r.x, r.z, k.bulldozer.x, k.bulldozer.z) < 7.5) {
            const angAway = Math.atan2(r.x - k.bulldozer.x, r.z - k.bulldozer.z);
            targetX = clamp(r.x + Math.sin(angAway) * 6.0, plot.x - 9.5, plot.x + 9.5);
            targetZ = clamp(r.z + Math.cos(angAway) * 6.0, plot.z - 9.5, plot.z + 9.5);
        }

        if (dCov > 0.9 || dist2D(r.x, r.z, targetX, targetZ) > 0.9) {
            moveSpd = 6.0;
            r.rig.pelvis.position.y = 0.94;
        } else {
            // Crouch behind cover
            r.rig.pelvis.position.y = 0.74;
        }
    } else {
        // Safe to build! Walk to current section being constructed
        r.rig.pelvis.position.y = 0.96;
        if (k.progress < 30) {
            const cornerIdx = Math.floor((k.progress / 30) * 4) % 4;
            const corners = [[-9.5, -9.5], [9.5, -9.5], [9.5, 9.5], [-9.5, 9.5]];
            targetX = plot.x + corners[cornerIdx][0];
            targetZ = plot.z + corners[cornerIdx][1];
        } else if (k.progress < 90) {
            const secIdx = clamp(Math.floor(((k.progress - 30) / 60) * plot.wallSections.length), 0, plot.wallSections.length - 1);
            const sec = plot.wallSections[secIdx];
            targetX = sec.wx + Math.sign(plot.x - sec.wx) * 1.6;
            targetZ = sec.wz + Math.sign(plot.z - sec.wz) * 1.6;
        } else {
            targetX = plot.x;
            targetZ = plot.z + 9.4;
        }

        const dWork = dist2D(r.x, r.z, targetX, targetZ);
        if (dWork > 1.2) {
            moveSpd = 4.6;
        } else {
            // Hammering / bricklaying animation
            r.workPhase += dt * 11;
            r.rig.armR.rotation.x = -0.9 + Math.sin(r.workPhase) * 0.65;
            r.rig.armL.rotation.x = -0.45 + Math.cos(r.workPhase * 0.5) * 0.2;
            if (Math.random() < dt * 2.8) {
                spawnBurst(r.x + Math.sin(r.yaw) * 0.9, (r.y || 0) + 1.1, r.z + Math.cos(r.yaw) * 0.9, '#fbbf24', 2, 3.5, 0.25);
            }
        }
    }

    if (moveSpd > 0) {
        const ang = Math.atan2(targetX - r.x, targetZ - r.z);
        r.yaw = lerpAngle(r.yaw, ang, dt * 9);
        r.x += Math.sin(r.yaw) * moveSpd * dt;
        r.z += Math.cos(r.yaw) * moveSpd * dt;
        r.walkPhase += dt * moveSpd * 2.1;
        r.rig.legL.rotation.x = Math.sin(r.walkPhase) * 0.55;
        r.rig.legR.rotation.x = -Math.sin(r.walkPhase) * 0.55;
        r.rig.armL.rotation.x = -Math.sin(r.walkPhase) * 0.45;
        r.rig.armR.rotation.x = Math.sin(r.walkPhase) * 0.45;
    } else {
        r.rig.legL.rotation.x *= Math.exp(-10 * dt);
        r.rig.legR.rotation.x *= Math.exp(-10 * dt);
        if (underThreat) {
            r.rig.armL.rotation.x = -0.8;
            r.rig.armR.rotation.x = -0.8;
        }
    }

    r.rig.root.position.set(r.x, r.y || 0, r.z);
    r.rig.root.rotation.y = r.yaw;

    // Update 3D overhead HP bar
    const hpRatio = clamp(r.hp / r.maxHp, 0, 1);
    r.barFill.scale.x = Math.max(0.01, hpRatio);
    r.barFill.position.x = -(1 - hpRatio) * 0.54;
    r.barFill.material.color.set(hpRatio > 0.5 ? '#22c55e' : (hpRatio > 0.25 ? '#f59e0b' : '#ef4444'));
    if (engine.camera) {
        r.barBg.lookAt(engine.camera.position);
        r.barFill.lookAt(engine.camera.position);
    }
}

export function updateKabzaMission(dt) {
    const p = state.player;
    if (!p) return;
    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;

    if (!state.kabza) {
        let nearPlot = null;
        for (const pl of state.kabzaPlots) {
            if (!pl.unlocked && dist2D(px, pz, pl.x, pl.z) < pl.r) {
                nearPlot = pl;
                break;
            }
        }
        const modalOpen = ui.kabzaResultModal && ui.kabzaResultModal.classList.contains('visible');
        if (ui.kabzaPromptPill) {
            if (nearPlot && !modalOpen) {
                if (state.stars > 0) {
                    ui.kabzaPromptPill.textContent = `🔒 ZAMEEN KABZA LOCKED — Lose Wanted (${'★'.repeat(state.stars)})`;
                } else {
                    ui.kabzaPromptPill.textContent = `[E] KABZA KARO — ZAMEEN KABZA (${nearPlot.name})`;
                }
                ui.kabzaPromptPill.classList.add('visible');
            } else {
                ui.kabzaPromptPill.classList.remove('visible');
            }
        }
        if (ui.kabzaHud) ui.kabzaHud.classList.remove('visible');
        return;
    }

    if (ui.kabzaPromptPill) ui.kabzaPromptPill.classList.remove('visible');
    const k = state.kabza;
    const enemiesLeft = countActiveKabzaEnemies(k);
    const bulldozerAlive = !!(k.bulldozer && k.bulldozer.hp > 0);
    const underThreat = k.waveActive && (enemiesLeft > 0 || bulldozerAlive);

    if (bulldozerAlive && enemiesLeft === 1 && !k._announcedOnlyBulldozer) {
        k._announcedOnlyBulldozer = true;
        rajuSay(k, 'Destroy Bulldozer! Bhai, sirf yeh Bulldozer bacha hai — uda do isko!', true);
    }

    // Clear active wave only when every attacker & bulldozer is eliminated
    if (k.waveActive && enemiesLeft === 0 && !bulldozerAlive) {
        k.waveActive = false;
        k.bulldozer = null;
        if (k.wave < 3) {
            showToast(`✅ Wave ${k.wave}/3 cleared! Raju Mistri is back to building!`, '#4ade80');
            rajuSay(k, 'Shabash bhai! Ab jaldi se aage ki deewar banata hoon!');
        } else {
            showToast('✅ Final assault cleared! Raju Mistri is finishing the main gate!', '#4ade80');
        }
    }

    // Construction progresses ONLY when safe (no active wave enemies)
    if (!underThreat) {
        const nextGate = k.wave < 3 ? WAVE_THRESHOLDS[k.wave] : 100;
        const buildRate = k.progress < 30 ? 4.2 : 3.4;
        k.progress = Math.min(nextGate, k.progress + dt * buildRate);

        if (k.wave < 3 && k.progress >= WAVE_THRESHOLDS[k.wave]) {
            spawnKabzaWave(k, k.wave + 1);
        }
    }

    updateRajuMistri(k, dt, underThreat);
    if (k.coverProps) {
        for (const cp of k.coverProps) {
            if (cp.drum && !underThreat) cp.drum.rotation.y += dt * 3.2;
        }
    }
    if (!p.vehicle && k.coverProps) {
        for (const cp of k.coverProps) {
            const dx = p.x - cp.x;
            const dz = p.z - cp.z;
            const ex = cp.hw + 0.45;
            const ez = cp.hd + 0.45;
            if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
                if (ex - Math.abs(dx) < ez - Math.abs(dz)) p.x = cp.x + (dx >= 0 ? ex : -ex);
                else p.z = cp.z + (dz >= 0 ? ez : -ez);
            }
        }
    }
    setKabzaPlotStageVisuals(k.plot, k.progress);

    const wallIntegrity = getKabzaWallIntegrity(k.plot);

    // Update Mission HUD
    if (ui.kabzaHud) {
        ui.kabzaHud.classList.add('visible');
        if (ui.kabzaStageLbl) ui.kabzaStageLbl.textContent = 'MISSION: ZAMEEN PE KABZA';
        if (ui.kabzaWaveLbl) ui.kabzaWaveLbl.textContent = `WAVE ${Math.max(1, k.wave)}/3`;
        if (ui.kabzaTimerLbl) ui.kabzaTimerLbl.textContent = `${Math.round(k.progress)}%`;
        if (ui.kabzaProgFill) ui.kabzaProgFill.style.width = `${k.progress}%`;
        if (ui.kabzaWallLbl) ui.kabzaWallLbl.textContent = `${wallIntegrity}%`;
        if (ui.kabzaHpFill) ui.kabzaHpFill.style.width = `${wallIntegrity}%`;
        if (ui.kabzaRajuLbl) ui.kabzaRajuLbl.textContent = `${Math.ceil(k.raju.hp)} HP`;
        if (ui.kabzaRajuFill) ui.kabzaRajuFill.style.width = `${clamp((k.raju.hp / k.raju.maxHp) * 100, 0, 100)}%`;
        if (ui.kabzaEnemiesLbl) ui.kabzaEnemiesLbl.textContent = `ENEMIES: ${enemiesLeft}`;
        if (ui.kabzaObjLbl) {
            if (bulldozerAlive && enemiesLeft === 1) ui.kabzaObjLbl.textContent = 'OBJECTIVE: DESTROY BULLDOZER';
            else if (bulldozerAlive) ui.kabzaObjLbl.textContent = 'OBJECTIVE: DESTROY BULLDOZER & ESCORTS';
            else if (underThreat) ui.kabzaObjLbl.textContent = 'OBJECTIVE: ELIMINATE ALL ATTACKERS';
            else if (k.progress >= 90) ui.kabzaObjLbl.textContent = 'OBJECTIVE: PROTECT RAJU (FINISHING GATE)';
            else ui.kabzaObjLbl.textContent = 'OBJECTIVE: PROTECT RAJU WHILE HE BUILDS';
        }
    }

    // Failure checks
    if (k.raju.hp <= 0) {
        finishKabzaMission(false, 'Raju Mistri got knocked out! Without the mistri, no wall can be built!');
        return;
    }
    if (wallIntegrity <= 0) {
        finishKabzaMission(false, 'The entire boundary wall was demolished! Plot lost!');
        return;
    }

    // Completion check (strictly requires all 3 waves cleared, 0 enemies, Raju alive, 100%)
    if (k.wave === 3 && !k.waveActive && enemiesLeft === 0 && !bulldozerAlive && k.progress >= 100 && wallIntegrity > 0) {
        finishKabzaMission(true);
    }
}
