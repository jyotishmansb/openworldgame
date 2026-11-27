import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { randInt } from '../utils/Math.js';
import { makeSignSprite } from '../utils/Textures.js';
import { engine, state } from '../core/State.js';
import { spawnExplodingBarrel } from './Props.js';
import { registerDestructibleShop } from './DestructibleShops.js';

export function buildVidhanBhavan(parent, cx, cz) {
    const { mats } = engine;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(46, 1.8, 32), mats.darkConc);
    plinth.position.y = 0.9; plinth.receiveShadow = true;

    const palace = new THREE.Mesh(new THREE.BoxGeometry(42, 14, 26), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.62 }));
    palace.position.y = 8.8; palace.castShadow = true; palace.receiveShadow = true;

    const colMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.5 });
    for (let px = -16; px <= 16; px += 3.2) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 14, 10), colMat);
        col.position.set(px, 8.8, 14.5);
        col.castShadow = true;
        g.add(col);
    }

    const pediment = new THREE.Mesh(new THREE.BoxGeometry(36, 2.5, 3.8), mats.darkConc);
    pediment.position.set(0, 16.5, 14.5);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.8, 4.2, 18), mats.concrete);
    drum.position.set(0, 17.5, 0); drum.castShadow = true;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(6.4, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.gold);
    dome.position.set(0, 19.5, 0); dome.castShadow = true;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 6.5, 8), mats.gold);
    spire.position.set(0, 27.5, 0);

    const fRim = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.7, 16), mats.concrete);
    fRim.position.set(0, 0.35, 23);
    const fWater = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.5, 16), new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.2 }));
    fWater.position.set(0, 0.45, 23);
    const fJet = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.5, 3.2, 8), new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.85 }));
    fJet.position.set(0, 2.2, 23);

    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 12, 6), mats.pole);
    flagPole.position.set(-16, 6.0, 23);
    const flagMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 0.08), new THREE.MeshStandardMaterial({ color: '#ff7a18' }));
    flagMesh.position.set(-14.7, 11.2, 23);

    g.add(plinth, palace, pediment, drum, dome, spire, fRim, fWater, fJet, flagPole, flagMesh);
    parent.add(g);
    state.buildings.push({ x: cx, z: cz, hw: 22, hd: 15 });
}

export function buildMetroStation(parent, cx, cz) {
    const { mats } = engine;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const deckY = 7.5, stationLen = 48, stationW = 14;

    [-18, 0, 18].forEach((pz) => {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.8, deckY, 2.8), mats.concrete);
        pylon.position.set(0, deckY / 2, pz); pylon.castShadow = true;
        const head = new THREE.Mesh(new THREE.BoxGeometry(stationW + 2, 1.4, 3.2), mats.concrete);
        head.position.set(0, deckY - 0.7, pz); head.castShadow = true;
        g.add(pylon, head);
    });

    const platform = new THREE.Mesh(new THREE.BoxGeometry(stationW, 1.1, stationLen), mats.darkConc);
    platform.position.set(0, deckY + 0.55, 0); platform.castShadow = true; platform.receiveShadow = true;

    const canopyMat = new THREE.MeshStandardMaterial({ color: '#0284c7', transparent: true, opacity: 0.75, roughness: 0.3 });
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(stationW * 0.55, stationW * 0.55, stationLen * 0.85, 12, 1, false, 0, Math.PI), canopyMat);
    canopy.rotation.z = Math.PI / 2;
    canopy.position.set(0, deckY + 4.8, 0);

    const trainMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35 });
    const trainStripe = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4 });
    [-13, 0, 13].forEach((tz) => {
        const car = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 11.5), trainMat);
        car.position.set(3.4, deckY + 2.7, tz); car.castShadow = true;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.55, 11.5), trainStripe);
        stripe.position.set(3.4, deckY + 2.4, tz);
        g.add(car, stripe);
    });

    const rampLen = 22;
    const rampHyp = Math.hypot(deckY + 1.1, rampLen);
    const rampAng = Math.atan2(deckY + 1.1, rampLen);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.65, rampHyp), mats.darkConc);
    ramp.position.set(-6.5, (deckY + 1.1) / 2, -stationLen / 2 - rampLen / 2 + 2);
    ramp.rotation.x = rampAng; ramp.castShadow = true; ramp.receiveShadow = true;

    g.add(platform, canopy, ramp);
    parent.add(g);
    // Only the three ground-level pylons block movement; cars and players can pass under the elevated deck
    [-18, 0, 18].forEach((pz) => {
        state.buildings.push({ x: cx, z: cz + pz, hw: 1.4, hd: 1.4 });
    });
}

export function buildCricketStadium(parent, cx, cz) {
    const { mats } = engine;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    if (!buildCricketStadium._assets) {
        const turfCanvas = document.createElement('canvas');
        turfCanvas.width = 512; turfCanvas.height = 512;
        const tg = turfCanvas.getContext('2d');
        const cxT = 256, cyT = 256;
        tg.fillStyle = '#15803d';
        tg.fillRect(0, 0, 512, 512);
        for (let r = 250; r > 18; r -= 22) {
            tg.beginPath();
            tg.arc(cxT, cyT, r, 0, Math.PI * 2);
            tg.fillStyle = (Math.floor(r / 22) % 2 === 0) ? '#16a34a' : '#15803d';
            tg.fill();
        }
        tg.strokeStyle = 'rgba(34, 197, 94, 0.16)';
        tg.lineWidth = 4;
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
            tg.beginPath();
            tg.moveTo(cxT, cyT);
            tg.lineTo(cxT + Math.cos(a) * 252, cyT + Math.sin(a) * 252);
            tg.stroke();
        }
        tg.save();
        tg.setLineDash([10, 8]);
        tg.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        tg.lineWidth = 3;
        tg.beginPath();
        tg.arc(cxT, cyT, 132, 0, Math.PI * 2);
        tg.stroke();
        tg.restore();
        tg.strokeStyle = '#ffffff';
        tg.lineWidth = 5;
        tg.beginPath();
        tg.arc(cxT, cyT, 244, 0, Math.PI * 2);
        tg.stroke();
        const turfTex = new THREE.CanvasTexture(turfCanvas);
        turfTex.colorSpace = THREE.SRGBColorSpace;

        const seatCanvas = document.createElement('canvas');
        seatCanvas.width = 512; seatCanvas.height = 256;
        const sg = seatCanvas.getContext('2d');
        sg.fillStyle = '#0f172a';
        sg.fillRect(0, 0, 512, 256);
        const rowColors = ['#1d4ed8', '#0284c7', '#2563eb', '#f97316', '#eab308', '#0284c7', '#1d4ed8', '#16a34a'];
        const crowdCols = ['#fef08a', '#ffffff', '#fb923c', '#38bdf8', '#f43f5e', '#facc15', '#e2e8f0'];
        for (let row = 0; row < 16; row++) {
            const y = row * 16;
            sg.fillStyle = rowColors[row % rowColors.length];
            sg.fillRect(0, y + 1, 512, 13);
            for (let x = 3; x < 512; x += 7) {
                if ((x * 13 + row * 7) % 5 !== 0) {
                    sg.fillStyle = crowdCols[(x + row * 3) % crowdCols.length];
                    sg.fillRect(x, y + 3, 4, 5);
                }
            }
        }
        sg.fillStyle = '#cbd5e1';
        for (let ax = 0; ax < 512; ax += 64) {
            sg.fillRect(ax, 0, 7, 256);
            sg.fillStyle = '#334155';
            sg.fillRect(ax + 1, 200, 5, 56);
            sg.fillStyle = '#cbd5e1';
        }
        const seatTex = new THREE.CanvasTexture(seatCanvas);
        seatTex.wrapS = THREE.RepeatWrapping;
        seatTex.repeat.set(3, 1);
        seatTex.colorSpace = THREE.SRGBColorSpace;

        const adCanvas = document.createElement('canvas');
        adCanvas.width = 512; adCanvas.height = 64;
        const ag = adCanvas.getContext('2d');
        const ads = [
            { bg: '#0f172a', fg: '#facc15', txt: 'THALA 07' },
            { bg: '#dc2626', fg: '#ffffff', txt: 'RAJDHANI COLA' },
            { bg: '#0284c7', fg: '#ffffff', txt: 'BHARAT TELECOM' },
            { bg: '#15803d', fg: '#fef08a', txt: 'THALA STADIUM' }
        ];
        ads.forEach((ad, i) => {
            ag.fillStyle = ad.bg;
            ag.fillRect(i * 128, 0, 128, 64);
            ag.strokeStyle = '#ffffff';
            ag.lineWidth = 2;
            ag.strokeRect(i * 128 + 2, 2, 124, 60);
            ag.fillStyle = ad.fg;
            ag.font = 'bold 14px "Segoe UI", sans-serif';
            ag.textAlign = 'center';
            ag.fillText(ad.txt, i * 128 + 64, 38);
        });
        const adTex = new THREE.CanvasTexture(adCanvas);
        adTex.wrapS = THREE.RepeatWrapping;
        adTex.repeat.set(4, 1);
        adTex.colorSpace = THREE.SRGBColorSpace;

        const sbCanvas = document.createElement('canvas');
        sbCanvas.width = 512; sbCanvas.height = 256;
        const jg = sbCanvas.getContext('2d');
        jg.fillStyle = '#090d16';
        jg.fillRect(0, 0, 512, 256);
        jg.strokeStyle = '#38bdf8';
        jg.lineWidth = 8;
        jg.strokeRect(6, 6, 500, 244);
        jg.fillStyle = '#f97316';
        jg.fillRect(18, 18, 476, 44);
        jg.fillStyle = '#ffffff';
        jg.font = '900 28px "Segoe UI", sans-serif';
        jg.textAlign = 'center';
        jg.fillText('🏏 THALA STADIUM', 256, 49);
        jg.fillStyle = '#22c55e';
        jg.font = '900 54px monospace';
        jg.fillText('IND  248/3', 256, 128);
        jg.fillStyle = '#facc15';
        jg.font = 'bold 26px monospace';
        jg.fillText('OVERS 18.4  •  CRR 13.28', 256, 174);
        jg.fillStyle = '#38bdf8';
        jg.font = 'bold 22px "Segoe UI", sans-serif';
        jg.fillText('THALA 77* (34)   |   SIXES: 14', 256, 222);
        const sbTex = new THREE.CanvasTexture(sbCanvas);
        sbTex.colorSpace = THREE.SRGBColorSpace;

        buildCricketStadium._assets = {
            turfMat: new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.85 }),
            seatMat: new THREE.MeshStandardMaterial({ map: seatTex, roughness: 0.72, side: THREE.DoubleSide }),
            adMat: new THREE.MeshStandardMaterial({ map: adTex, emissive: '#1e293b', emissiveIntensity: 0.35, roughness: 0.4, side: THREE.DoubleSide }),
            sbMat: new THREE.MeshStandardMaterial({ map: sbTex, emissiveMap: sbTex, emissive: '#ffffff', emissiveIntensity: 0.85, roughness: 0.3 }),
            outerWallMat: new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65, side: THREE.DoubleSide }),
            ribMat: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.5 }),
            roofMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45, metalness: 0.15, side: THREE.DoubleSide }),
            roofTrimMat: new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4, metalness: 0.25 }),
            ledRibbonMat: new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#f97316', emissiveIntensity: 0.9 }),
            pitchMat: new THREE.MeshStandardMaterial({ color: '#d4a373', roughness: 0.92 }),
            creaseMat: new THREE.MeshBasicMaterial({ color: '#ffffff' })
        };
    }
    const A = buildCricketStadium._assets;

    const plinth = new THREE.Mesh(new THREE.RingGeometry(16.5, 26.4, 32), mats.darkConc);
    plinth.rotation.x = -Math.PI / 2; plinth.position.y = 0.08; plinth.receiveShadow = true;

    const outerWall = new THREE.Group();
    const wallGap = 0.095;
    for (let q = 0; q < 4; q++) {
        const seg = new THREE.Mesh(
            new THREE.CylinderGeometry(24.6, 24.8, 7.8, 10, 1, true, q * (Math.PI / 2) + wallGap, Math.PI / 2 - wallGap * 2),
            A.outerWallMat
        );
        seg.position.y = 3.9; seg.castShadow = true; seg.receiveShadow = true;
        outerWall.add(seg);
    }
    const topParapet = new THREE.Mesh(new THREE.TorusGeometry(24.6, 0.35, 8, 32), A.roofTrimMat);
    topParapet.rotation.x = Math.PI / 2; topParapet.position.y = 7.85;

    const roofGroup = new THREE.Group();
    for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const cos = Math.cos(ang), sin = Math.sin(ang);

        if (i % 6 !== 0) {
            const fin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 8.2, 1.35), A.ribMat);
            fin.position.set(cos * 24.9, 4.1, sin * 24.9);
            fin.rotation.y = -ang + Math.PI / 2;
            fin.castShadow = true;
            roofGroup.add(fin);
        }

        const truss = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 7.6), mats.pole);
        truss.position.set(cos * 21.8, 8.75, sin * 21.8);
        truss.rotation.y = -ang + Math.PI / 2;
        truss.rotation.x = -0.14;
        roofGroup.add(truss);
    }

    const roofCanopy = new THREE.Mesh(new THREE.CylinderGeometry(18.0, 25.2, 1.25, 32, 1, true), A.roofMat);
    roofCanopy.position.y = 8.95; roofCanopy.castShadow = true;
    const innerRoofRim = new THREE.Mesh(new THREE.TorusGeometry(18.0, 0.22, 8, 32), A.roofTrimMat);
    innerRoofRim.rotation.x = Math.PI / 2; innerRoofRim.position.y = 9.55;
    roofGroup.add(roofCanopy, innerRoofRim);

    const lowerBowl = new THREE.Group();
    const bowlGap = 0.135;
    for (let q = 0; q < 4; q++) {
        const seg = new THREE.Mesh(
            new THREE.CylinderGeometry(21.2, 16.6, 3.8, 10, 1, true, q * (Math.PI / 2) + bowlGap, Math.PI / 2 - bowlGap * 2),
            A.seatMat
        );
        seg.position.y = 2.05; seg.receiveShadow = true;
        lowerBowl.add(seg);
    }

    const midRibbon = new THREE.Mesh(new THREE.CylinderGeometry(21.35, 21.35, 0.55, 32, 1, true), A.ledRibbonMat);
    midRibbon.position.y = 4.22;

    const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(24.3, 21.0, 3.4, 32, 1, true), A.seatMat);
    upperBowl.position.y = 6.2; upperBowl.receiveShadow = true;

    [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach((ang) => {
        const gate = new THREE.Group();
        gate.position.set(Math.sin(ang) * 24.8, 0, Math.cos(ang) * 24.8);
        gate.rotation.y = ang;

        const pilL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.8), mats.darkConc);
        pilL.position.set(-2.65, 2.2, 0);
        const pilR = pilL.clone();
        pilR.position.x = 2.65;
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.1, 1.8), mats.darkConc);
        lintel.position.set(0, 4.15, 0);
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 2.8), A.roofTrimMat);
        canopy.position.set(0, 4.85, 0.6);
        const gateGlow = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 0.2), mats.gold);
        gateGlow.position.set(0, 3.85, 0.95);

        const tunWallL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, 8.6), A.outerWallMat);
        tunWallL.position.set(-2.35, 1.9, -4.3);
        const tunWallR = tunWallL.clone();
        tunWallR.position.x = 2.35;
        const tunRoof = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.35, 8.6), mats.darkConc);
        tunRoof.position.set(0, 3.85, -4.3);

        gate.add(pilL, pilR, lintel, canopy, gateGlow, tunWallL, tunWallR, tunRoof);
        g.add(gate);
    });

    const grass = new THREE.Mesh(new THREE.CircleGeometry(16.6, 32), A.turfMat);
    grass.rotation.x = -Math.PI / 2; grass.position.y = 0.16; grass.receiveShadow = true;

    const boundaryBoards = new THREE.Group();
    for (let q = 0; q < 4; q++) {
        const seg = new THREE.Mesh(
            new THREE.CylinderGeometry(16.45, 16.45, 0.58, 10, 1, true, q * (Math.PI / 2) + bowlGap, Math.PI / 2 - bowlGap * 2),
            A.adMat
        );
        seg.position.y = 0.45;
        boundaryBoards.add(seg);
    }

    const pitchStrip = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 14.2), A.pitchMat);
    pitchStrip.rotation.x = -Math.PI / 2; pitchStrip.position.y = 0.19; pitchStrip.receiveShadow = true;

    [-5.8, 5.8].forEach((wz) => {
        const popCrease = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.08), A.creaseMat);
        popCrease.rotation.x = -Math.PI / 2;
        popCrease.position.set(0, 0.205, wz > 0 ? wz - 0.9 : wz + 0.9);
        const bowlCrease = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.07), A.creaseMat);
        bowlCrease.rotation.x = -Math.PI / 2;
        bowlCrease.position.set(0, 0.205, wz);
        g.add(popCrease, bowlCrease);

        for (let wx = -0.28; wx <= 0.28; wx += 0.28) {
            const st = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 6), mats.bamboo);
            st.position.set(wx, 0.58, wz);
            g.add(st);
        }
        const bail = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.04), mats.gold);
        bail.position.set(0, 0.98, wz);
        g.add(bail);
    });

    [-13.5, 13.5].forEach((sz) => {
        const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.1, 0.25), mats.pole);
        screenFrame.position.set(0, 1.25, sz);
        const screenFace = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.75, 0.3), A.outerWallMat);
        screenFace.position.set(0, 1.25, sz);
        g.add(screenFrame, screenFace);
    });
    [-14.6, 14.6].forEach((dx, idx) => {
        const dugout = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, 4.4), idx === 0 ? A.roofTrimMat : A.ledRibbonMat);
        dugout.position.set(dx, 0.9, 0);
        g.add(dugout);
    });

    const vipBox = new THREE.Mesh(new THREE.BoxGeometry(11.5, 3.2, 3.4), mats.winGlass);
    vipBox.position.set(0, 9.2, -22.2);
    const vipRoof = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.45, 4.2), A.roofMat);
    vipRoof.position.set(0, 11.0, -22.2);
    const vipTrim = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.25, 0.3), mats.gold);
    vipTrim.position.set(0, 10.8, -20.1);
    g.add(vipBox, vipRoof, vipTrim);

    [-4.2, 4.2].forEach((sx) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 4.2, 6), mats.pole);
        post.position.set(sx, 9.4, 23.0);
        g.add(post);
    });
    const jFrame = new THREE.Mesh(new THREE.BoxGeometry(11.6, 5.4, 0.7), mats.pole);
    jFrame.position.set(0, 11.8, 23.0);
    const jScreen = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 4.8), A.sbMat);
    jScreen.position.set(0, 11.8, 22.62);
    jScreen.rotation.y = Math.PI;
    const jScreenBack = jScreen.clone();
    jScreenBack.position.z = 23.38;
    jScreenBack.rotation.y = 0;
    g.add(jFrame, jScreen, jScreenBack);

    [
        { fx: -20.5, fz: -20.5 }, { fx: 20.5, fz: -20.5 },
        { fx: -20.5, fz: 20.5 }, { fx: 20.5, fz: 20.5 }
    ].forEach((fl) => {
        const pylon = new THREE.Group();
        pylon.position.set(fl.fx, 0, fl.fz);
        pylon.rotation.y = Math.atan2(-fl.fx, -fl.fz);

        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.72, 21.5, 8), mats.pole);
        mast.position.y = 10.75; mast.castShadow = true;
        const neck = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 2.2), mats.pole);
        neck.position.set(0, 21.3, 0.9);
        const headFrame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.6, 0.45), mats.pole);
        headFrame.position.set(0, 21.5, 1.9);
        headFrame.rotation.x = 0.42;

        for (let lx = -1.35; lx <= 1.35; lx += 0.9) {
            for (let ly = -0.6; ly <= 0.6; ly += 1.2) {
                const pod = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.75, 0.2), mats.headlight);
                pod.position.set(lx, 21.5 + ly * 0.9, 2.08 - ly * 0.4);
                pod.rotation.x = 0.42;
                pylon.add(pod);
            }
        }
        pylon.add(mast, neck, headFrame);
        g.add(pylon);
    });

    const flagCols = ['#ff7a18', '#ffffff', '#16a34a', '#0284c7'];
    for (let f = 0; f < 8; f++) {
        const ang = (f / 8) * Math.PI * 2 + Math.PI / 8;
        const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 4), mats.pole);
        fp.position.set(Math.cos(ang) * 24.4, 9.0, Math.sin(ang) * 24.4);
        const flg = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.06), new THREE.MeshStandardMaterial({ color: flagCols[f % flagCols.length] }));
        flg.position.set(Math.cos(ang) * 24.4 + 0.55, 9.8, Math.sin(ang) * 24.4);
        g.add(fp, flg);
    }

    const STADIUM_SCALE = 1.35;
    g.scale.set(STADIUM_SCALE, 1.25, STADIUM_SCALE);
    g.add(plinth, outerWall, topParapet, roofGroup, lowerBowl, midRibbon, upperBowl, grass, boundaryBoards, pitchStrip);
    parent.add(g);
    state.stadiums.push({
        x: cx,
        z: cz,
        innerR: 16.2 * STADIUM_SCALE,
        outerR: 25.0 * STADIUM_SCALE,
        gateHalfW: 2.1 * STADIUM_SCALE
    });
}

export function buildOldBazaar(parent, cx, cz, awningPalette) {
    const { mats } = engine;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const stallOffsets = [
        { x: -14, z: -14 }, { x: 0, z: -14 }, { x: 14, z: -14 },
        { x: -14, z: 0 }, { x: 14, z: 0 },
        { x: -14, z: 14 }, { x: 0, z: 14 }, { x: 14, z: 14 },
        { x: -7, z: -7 }, { x: 7, z: -7 }, { x: -7, z: 7 }, { x: 7, z: 7 }
    ];

    stallOffsets.forEach((st, idx) => {
        const stGrp = new THREE.Group();
        stGrp.position.set(st.x, 0, st.z);

        const stall = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.6, 4.2), mats.wood);
        stall.position.set(0, 1.3, 0); stall.castShadow = true;

        const awnCol = awningPalette[idx % awningPalette.length];
        const awning = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.25, 4.8), new THREE.MeshStandardMaterial({ color: awnCol, roughness: 0.6 }));
        awning.position.set(0, 2.7, 0); awning.rotation.x = 0.15; awning.castShadow = true;

        const spiceCol = ['#f59e0b', '#dc2626', '#16a34a', '#eab308'][idx % 4];
        const spice = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.9, 6), new THREE.MeshStandardMaterial({ color: spiceCol, roughness: 0.9 }));
        spice.position.set(0.9, 1.8, 0.8);

        stGrp.add(stall, awning, spice);
        g.add(stGrp);
        const sType = ['kiosk', 'veg', 'tent'][idx % 3];
        registerDestructibleShop({
            id: `bazaar_${Math.round(cx + st.x)}_${Math.round(cz + st.z)}`,
            type: sType,
            x: cx + st.x,
            z: cz + st.z,
            hw: 2.5,
            hd: 2.2,
            group: stGrp,
            parts: { counter: stall, roof: awning, items: [spice] }
        });
    });

    for (let bx = -14; bx <= 14; bx += 7) {
        const string = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 28, 4), mats.pole);
        string.rotation.z = Math.PI / 2;
        string.position.set(bx, 4.6, 0);
        g.add(string);
    }

    parent.add(g);
}

export function buildContainerYard(parent, cx, cz) {
    const { mats } = engine;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const cColors = ['#0284c7', '#dc2626', '#ea580c', '#16a34a', '#eab308', '#475569'];
    let cIdx = 0;

    [-16, -6, 4, 14].forEach((px) => {
        [-14, 0, 14].forEach((pz) => {
            const stackH = randInt(2, 3);
            for (let h = 0; h < stackH; h++) {
                cIdx++;
                const col = cColors[cIdx % cColors.length];
                const box = new THREE.Mesh(
                    new THREE.BoxGeometry(5.8, 2.9, 11.2),
                    new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 })
                );
                box.position.set(px, h * 2.95 + 1.48, pz);
                box.castShadow = true; box.receiveShadow = true;

                const door = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.7, 0.2), mats.darkConc);
                door.position.set(px, h * 2.95 + 1.48, pz + 5.65);
                g.add(box, door);
            }
            state.buildings.push({ x: cx + px, z: cz + pz, hw: 3.1, hd: 5.8 });
        });
    });

    const craneY = 17, craneSpan = 36;
    const legMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.4 });
    [-18, 18].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.6, craneY, 1.6), legMat);
        leg.position.set(lx, craneY / 2, 0); leg.castShadow = true;
        g.add(leg);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(craneSpan + 4, 2.4, 4.2), legMat);
    beam.position.set(0, craneY, 0); beam.castShadow = true;
    g.add(beam);

    parent.add(g);
}

export function buildLakesideGhat(parent, cx, cz) {
    const { mats } = engine;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const sandStone = new THREE.MeshStandardMaterial({ color: '#e7c697', roughness: 0.82 });
    const redStone = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.72 });
    const darkStone = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
    const saffronMat = new THREE.MeshStandardMaterial({ color: '#ff7a18', roughness: 0.6 });

    const lakeBed = new THREE.Mesh(new THREE.BoxGeometry(38, 0.35, 26), darkStone);
    lakeBed.position.set(0, 0.05, 6);
    const lakeRimS = new THREE.Mesh(new THREE.BoxGeometry(39.6, 0.75, 1.4), sandStone);
    lakeRimS.position.set(0, 0.38, 19.2);
    const lakeRimW = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 27.6), sandStone);
    lakeRimW.position.set(-19.2, 0.38, 6.0);
    const lakeRimE = lakeRimW.clone(); lakeRimE.position.x = 19.2;

    const water = new THREE.Mesh(
        new THREE.PlaneGeometry(37, 25, 16, 12),
        new THREE.MeshStandardMaterial({
            color: '#0284c7',
            emissive: '#0369a1',
            emissiveIntensity: 0.22,
            roughness: 0.14,
            metalness: 0.45
        })
    );
    water.rotation.x = -Math.PI / 2; water.position.set(0, 0.28, 6);
    g.add(lakeBed, lakeRimS, lakeRimW, lakeRimE, water);

    for (let s = 0; s < 6; s++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(38, 0.38, 2.0), sandStone);
        step.position.set(0, (6 - s) * 0.36, -9.5 + s * 1.75);
        step.receiveShadow = true; step.castShadow = true;
        g.add(step);
    }

    for (let d = 0; d < 10; d++) {
        const dx = -14 + d * 3.1 + (d % 2) * 0.6;
        const dz = 1.5 + ((d * 3.7) % 12);
        const diya = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.1, 8), darkStone);
        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), mats.amberGlow);
        flame.position.y = 0.12;
        const diyaGrp = new THREE.Group();
        diyaGrp.add(diya, flame);
        diyaGrp.position.set(cx + dx, 0.32, cz + dz);
        parent.add(diyaGrp);
        state.floatingRiverProps.push({ mesh: diyaGrp, baseY: 0.32, phase: d * 0.9 });
    }
    const gBoat = new THREE.Group();
    const gbHull = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 4.6), mats.wood);
    const gbBench = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.5), saffronMat);
    gbBench.position.y = 0.32;
    gBoat.add(gbHull, gbBench);
    gBoat.position.set(cx - 11, 0.45, cz + 4.5);
    gBoat.rotation.y = 0.35;
    parent.add(gBoat);
    state.floatingRiverProps.push({ mesh: gBoat, baseY: 0.45, phase: 1.2 });

    const templeBase = new THREE.Mesh(new THREE.BoxGeometry(13.2, 2.2, 12.6), sandStone);
    templeBase.position.set(0, 3.1, -15.5); templeBase.castShadow = true; templeBase.receiveShadow = true;
    const templeSteps = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.8, 2.2), sandStone);
    templeSteps.position.set(0, 2.6, -8.5);

    const templeBody = new THREE.Mesh(new THREE.BoxGeometry(7.6, 6.8, 7.6), redStone);
    templeBody.position.set(0, 7.6, -16.8); templeBody.castShadow = true;
    [[-3.8, -3.8], [3.8, -3.8], [-3.8, 3.8], [3.8, 3.8]].forEach(([px, pz]) => {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7.0, 0.7), sandStone);
        pil.position.set(px, 7.6, -16.8 + pz);
        g.add(pil);
    });

    [-2.4, 2.4].forEach((px) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 4.8, 10), sandStone);
        col.position.set(px, 6.6, -11.2); col.castShadow = true;
        g.add(col);
    });
    const mandapRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.4, 4), redStone);
    mandapRoof.rotation.y = Math.PI / 4;
    mandapRoof.position.set(0, 10.2, -12.0);

    for (let bx = -18; bx <= 18; bx += 4.5) {
        const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.05, 8), sandStone);
        bol.position.set(bx, 2.5, -10.2);
        g.add(bol);
    }

    const shik1 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 3.2, 8), redStone);
    shik1.position.set(0, 12.6, -16.8);
    const shik2 = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.1, 3.4, 8), mats.gold);
    shik2.position.set(0, 15.9, -16.8);
    const shik3 = new THREE.Mesh(new THREE.ConeGeometry(2.0, 3.6, 8), mats.gold);
    shik3.position.set(0, 19.4, -16.8);
    const amalaka = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.28, 6, 12), mats.gold);
    amalaka.rotation.x = Math.PI / 2; amalaka.position.set(0, 21.0, -16.8);
    const trishulShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.0, 6), mats.gold);
    trishulShaft.position.set(0, 22.8, -16.8);
    const flagMesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 0.06), saffronMat);
    flagMesh.position.set(0.85, 23.6, -16.8);

    [-14.5, 14.5].forEach((cxp) => {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.8, 4.4), sandStone);
        plinth.position.set(cxp, 2.4, -12.5);
        [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]].forEach(([px, pz]) => {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.2, 8), sandStone);
            col.position.set(cxp + px, 4.4, -12.5 + pz);
            g.add(col);
        });
        const chRoof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 4.2), redStone);
        chRoof.position.set(cxp, 6.1, -12.5);
        const chDome = new THREE.Mesh(new THREE.SphereGeometry(1.85, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.gold);
        chDome.position.set(cxp, 6.25, -12.5);
        g.add(plinth, chRoof, chDome);
    });

    [-7.2, 7.2].forEach((lx) => {
        const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 3.4, 8), mats.gold);
        lampPost.position.set(lx, 3.6, -6.5);
        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), mats.amberGlow);
        flame.position.set(lx, 5.5, -6.5);
        g.add(lampPost, flame);
    });

    const chabutra = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.7, 12), sandStone);
    chabutra.position.set(15.5, 2.3, -3.5);
    const tTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 4.2, 8), mats.wood);
    tTrunk.position.set(15.5, 4.6, -3.5);
    const tCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2, 1), new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 }));
    tCrown.position.set(15.5, 7.4, -3.5);

    g.add(
        templeBase, templeSteps, templeBody, mandapRoof,
        shik1, shik2, shik3, amalaka, trishulShaft, flagMesh, chabutra, tTrunk, tCrown
    );
    parent.add(g);
    state.buildings.push({ x: cx, z: cz - 15.5, hw: 6.8, hd: 6.5 });
    state.buildings.push({ x: cx, z: cz + 4.5, hw: 19.8, hd: 15.0, vehOnly: true });
}

export function buildPetrolPump(parent, cx, cz, brandName) {
    const { mats } = engine;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(26, 1.4, 16), mats.concrete);
    canopy.position.set(0, 6.2, 0); canopy.castShadow = true;
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(26.4, 0.9, 16.4), new THREE.MeshStandardMaterial({ color: '#e11d48', emissive: '#9f1239', emissiveIntensity: 0.4 }));
    fascia.position.set(0, 6.2, 0);

    [-9, 9].forEach((px) => {
        [-5, 5].forEach((pz) => {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 6.2, 8), mats.pole);
            col.position.set(px, 3.1, pz); col.castShadow = true;
            g.add(col);
        });
    });

    const pumpMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    [-6, 6].forEach((px) => {
        [-3.5, 3.5].forEach((pz) => {
            const island = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 1.2), mats.darkConc);
            island.position.set(px, 0.18, pz);
            const pump = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 0.9), pumpMat);
            pump.position.set(px, 1.25, pz); pump.castShadow = true;
            g.add(island, pump);
        });
    });

    const shop = new THREE.Mesh(new THREE.BoxGeometry(18, 4.5, 8), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 }));
    shop.position.set(0, 2.25, 12); shop.castShadow = true;
    const shopSign = makeSignSprite(`⛽ ${brandName}`, '#e11d48', '#ffffff');
    shopSign.position.set(0, 5.8, 12);

    g.add(canopy, fascia, shop, shopSign);

    const barrelPositions = [
        { x: cx - 11, z: cz - 7 }, { x: cx - 11, z: cz - 5.5 },
        { x: cx + 11, z: cz - 7 }, { x: cx + 11, z: cz - 5.5 },
        { x: cx - 10, z: cz + 6 }, { x: cx + 10, z: cz + 6 }
    ];
    barrelPositions.forEach((bp) => {
        spawnExplodingBarrel(parent, bp.x, bp.z);
    });

    parent.add(g);
    state.buildings.push({ x: cx, z: cz + 12, hw: 9.5, hd: 4.5 });
}

