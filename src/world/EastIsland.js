import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { ISLAND_CENTER, BRIDGE_Z, RIVER_WATER_Y } from '../config/constants.js';
import { clamp } from '../utils/Math.js';
import { makeSignSprite, mountSignOnPole, makeIslandDetailTexture } from '../utils/Textures.js';
import { getIslandTerrainHeight } from '../systems/Terrain.js';
import { buildOldBazaar } from './Landmarks.js';
import { spawnExplodingBarrel } from './Props.js';
import { engine, state } from '../core/State.js';

export function buildInternationalAirport(isl, detailGrp, addLandmark) {
    const { mats } = engine;
    const ap = new THREE.Group();
    const apY = 1.66;
    state.airportPos = { x: 690, z: -230, y: apY };

    const rwyC = document.createElement('canvas');
    rwyC.width = 1024; rwyC.height = 256;
    const rg = rwyC.getContext('2d');
    rg.fillStyle = '#1e293b';
    rg.fillRect(0, 0, 1024, 256);
    for (let k = 0; k < 2200; k++) {
        const x = (Math.sin(k * 12.9898) * 43758.5453 % 1 + 1) % 1 * 1024;
        const y = (Math.sin(k * 78.233) * 24634.6345 % 1 + 1) % 1 * 256;
        rg.fillStyle = k % 2 === 0 ? 'rgba(15,23,42,0.35)' : 'rgba(203,213,225,0.08)';
        rg.fillRect(x, y, 2, 2);
    }
    rg.fillStyle = '#f8fafc';
    rg.fillRect(0, 10, 1024, 6);
    rg.fillRect(0, 240, 1024, 6);
    for (let ky = 24; ky <= 216; ky += 24) {
        rg.fillRect(14, ky, 34, 12);
        rg.fillRect(976, ky, 34, 12);
    }
    rg.save();
    rg.font = '900 38px "Segoe UI", sans-serif';
    rg.textAlign = 'center';
    rg.textBaseline = 'middle';
    rg.translate(82, 128); rg.rotate(Math.PI / 2); rg.fillText('09', 0, 0);
    rg.restore();
    rg.save();
    rg.font = '900 38px "Segoe UI", sans-serif';
    rg.textAlign = 'center';
    rg.textBaseline = 'middle';
    rg.translate(942, 128); rg.rotate(-Math.PI / 2); rg.fillText('27', 0, 0);
    rg.restore();
    for (let x = 135; x < 890; x += 48) rg.fillRect(x, 124, 26, 8);
    rg.fillRect(130, 56, 40, 12); rg.fillRect(130, 188, 40, 12);
    rg.fillRect(854, 56, 40, 12); rg.fillRect(854, 188, 40, 12);

    const rwyTex = new THREE.CanvasTexture(rwyC);
    rwyTex.colorSpace = THREE.SRGBColorSpace;
    const rwyMat = new THREE.MeshStandardMaterial({ map: rwyTex, roughness: 0.86 });
    const apronMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 });
    const taxiMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.88 });
    const yellowMat = new THREE.MeshBasicMaterial({ color: '#facc15' });

    const mainRwy = new THREE.Mesh(new THREE.BoxGeometry(316, 0.14, 22), rwyMat);
    mainRwy.position.set(690, apY + 0.02, -268);
    mainRwy.receiveShadow = true;
    ap.add(mainRwy);

    const secRwy = new THREE.Mesh(new THREE.BoxGeometry(14, 0.12, 74), taxiMat);
    secRwy.position.set(548, apY + 0.015, -219);
    secRwy.receiveShadow = true;
    const secLine = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 68), new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
    secLine.rotation.x = -Math.PI / 2; secLine.position.set(548, apY + 0.085, -219);
    ap.add(secRwy, secLine);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(275, 0.1, 44), apronMat);
    apron.position.set(702, apY + 0.01, -218); apron.receiveShadow = true;
    const taxiParallel = new THREE.Mesh(new THREE.BoxGeometry(290, 0.1, 10), taxiMat);
    taxiParallel.position.set(692, apY + 0.012, -245); taxiParallel.receiveShadow = true;
    ap.add(apron, taxiParallel);
    [585, 665, 735, 815].forEach((tx) => {
        const link = new THREE.Mesh(new THREE.BoxGeometry(10, 0.11, 22), taxiMat);
        link.position.set(tx, apY + 0.014, -254);
        const tLine = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 22), yellowMat);
        tLine.rotation.x = -Math.PI / 2; tLine.position.set(tx, apY + 0.08, -254);
        ap.add(link, tLine);
    });
    const taxiLineMain = new THREE.Mesh(new THREE.PlaneGeometry(282, 0.35), yellowMat);
    taxiLineMain.rotation.x = -Math.PI / 2; taxiLineMain.position.set(692, apY + 0.08, -245);
    ap.add(taxiLineMain);

    const edgePts = [];
    for (let rx = 536; rx <= 844; rx += 16) {
        edgePts.push({ x: rx, z: -279.5 });
        edgePts.push({ x: rx, z: -256.5 });
    }
    const edgeInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.22, 0.45, 6), mats.headlight, edgePts.length);
    const dum = new THREE.Object3D();
    edgePts.forEach((ep, i) => {
        dum.position.set(ep.x, apY + 0.25, ep.z); dum.updateMatrix();
        edgeInst.setMatrixAt(i, dum.matrix);
    });
    ap.add(edgeInst);

    const termGlassMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.42, roughness: 0.15, metalness: 0.4, side: THREE.DoubleSide });
    const termRoofMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45, metalness: 0.2 });
    const termFloor = new THREE.Mesh(new THREE.BoxGeometry(74, 0.2, 22), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.6 }));
    termFloor.position.set(690, apY + 0.1, -182); termFloor.receiveShadow = true;
    const termRoof = new THREE.Mesh(new THREE.BoxGeometry(78, 0.85, 26), termRoofMat);
    termRoof.position.set(690, apY + 8.6, -182); termRoof.castShadow = true;
    const tWallL = new THREE.Mesh(new THREE.BoxGeometry(11, 8.2, 21), termRoofMat);
    tWallL.position.set(658.5, apY + 4.1, -182);
    const tWallR = tWallL.clone(); tWallR.position.x = 721.5;
    state.buildings.push({ x: 658.5, z: -182, hw: 5.7, hd: 10.7 }, { x: 721.5, z: -182, hw: 5.7, hd: 10.7 });
    [-171.2, -192.8].forEach((gz) => {
        [-20, 20].forEach((gxOff) => {
            const gl = new THREE.Mesh(new THREE.BoxGeometry(18, 7.6, 0.25), termGlassMat);
            gl.position.set(690 + gxOff, apY + 3.9, gz);
            ap.add(gl);
        });
    });
    ap.add(termFloor, termRoof, tWallL, tWallR);

    const counterMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.5 });
    for (let cx = 672; cx <= 708; cx += 12) {
        const desk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.15, 1.4), counterMat);
        desk.position.set(cx, apY + 0.75, -176);
        detailGrp.add(desk);
    }
    [682, 698].forEach((sx) => {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.6), mats.pole);
        arch.position.set(sx, apY + 1.5, -182);
        detailGrp.add(arch);
    });
    const bagBelt = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.55, 8, 20), mats.tire);
    bagBelt.rotation.x = Math.PI / 2; bagBelt.position.set(706, apY + 0.55, -186);
    const cafe = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.8, 4.5), new THREE.MeshStandardMaterial({ color: '#f97316' }));
    cafe.position.set(672, apY + 1.5, -188);
    const fids = new THREE.Mesh(new THREE.BoxGeometry(9.0, 2.4, 0.25), mats.blueGlow);
    fids.position.set(690, apY + 5.8, -178);
    const termSign = makeSignSprite('✈️ DWEEP INTERNATIONAL AIRPORT', '#0284c7', '#ffffff');
    termSign.scale.set(14, 3.2, 1);
    mountSignOnPole(ap, termSign, 690, apY + 11.2, -169, apY + 8.6);
    detailGrp.add(bagBelt, cafe, fids);

    const atcShaft = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.6, 22, 10), termRoofMat);
    atcShaft.position.set(626, apY + 11, -196); atcShaft.castShadow = true;
    const atcCab = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 4.2, 4.2, 10), termGlassMat);
    atcCab.position.set(626, apY + 24, -196);
    const atcRoof = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, 0.7, 10), mats.darkConc);
    atcRoof.position.set(626, apY + 26.4, -196);
    const radarDish = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 0.35), mats.gold);
    radarDish.position.set(626, apY + 28.4, -196);
    state.atcRadar = radarDish;
    ap.add(atcShaft, atcCab, atcRoof, radarDish);
    state.buildings.push({ x: 626, z: -196, hw: 3.8, hd: 3.8 });

    [582, 778, 816].forEach((hx) => {
        const hWallL = new THREE.Mesh(new THREE.BoxGeometry(1.0, 8.5, 20), mats.darkConc);
        hWallL.position.set(hx - 9.5, apY + 4.25, -200);
        const hWallR = hWallL.clone(); hWallR.position.x = hx + 9.5;
        const hBack = new THREE.Mesh(new THREE.BoxGeometry(20, 8.5, 1.0), mats.darkConc);
        hBack.position.set(hx, apY + 4.25, -190.5);
        const hRoof = new THREE.Mesh(new THREE.CylinderGeometry(10.2, 10.2, 20, 12, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#64748b', side: THREE.DoubleSide }));
        hRoof.rotation.z = Math.PI / 2; hRoof.rotation.y = Math.PI / 2;
        hRoof.position.set(hx, apY + 8.5, -200);
        ap.add(hWallL, hWallR, hBack, hRoof);
        state.buildings.push(
            { x: hx - 9.5, z: -200, hw: 0.7, hd: 10.2 },
            { x: hx + 9.5, z: -200, hw: 0.7, hd: 10.2 },
            { x: hx, z: -190.5, hw: 10.2, hd: 0.7 }
        );
    });

    const cargoB = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 16), mats.concrete);
    cargoB.position.set(844, apY + 3.25, -202);
    state.buildings.push({ x: 844, z: -202, hw: 8.2, hd: 8.2 });
    const fireB = new THREE.Mesh(new THREE.BoxGeometry(12, 5.2, 10), new THREE.MeshStandardMaterial({ color: '#dc2626' }));
    fireB.position.set(604, apY + 2.6, -196);
    state.buildings.push({ x: 604, z: -196, hw: 6.2, hd: 5.2 });
    [-203, -195].forEach((fz) => {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 5.5, 14), termRoofMat);
        tank.position.set(748, apY + 2.75, fz);
        ap.add(tank);
    });
    state.buildings.push({ x: 748, z: -199, hw: 3.6, hd: 7.8 });
    const vipB = new THREE.Mesh(new THREE.BoxGeometry(12, 5.2, 10), new THREE.MeshStandardMaterial({ color: '#fef3c7' }));
    vipB.position.set(646, apY + 2.6, -184);
    state.buildings.push({ x: 646, z: -184, hw: 6.2, hd: 5.2 });
    ap.add(cargoB, fireB, vipB);

    const parkLot = new THREE.Mesh(new THREE.BoxGeometry(56, 0.1, 14), taxiMat);
    parkLot.position.set(690, apY + 0.01, -166);
    ap.add(parkLot);

    [
        { x: 644, z: -214 }, { x: 732, z: -214 }, { x: 844, z: -242 }
    ].forEach((hp) => {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.8, 0.16, 18), mats.darkConc);
        pad.position.set(hp.x, apY + 0.08, hp.z);
        const ring = new THREE.Mesh(new THREE.RingGeometry(4.8, 5.4, 18), new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(hp.x, apY + 0.18, hp.z);
        ap.add(pad, ring);
    });

    const fencePts = [];
    for (let fx = 531; fx <= 850; fx += 14) fencePts.push({ x: fx, z: -286, ry: 0 });
    for (let fz = -279; fz <= -175; fz += 14) {
        fencePts.push({ x: 524, z: fz, ry: Math.PI / 2 });
        fencePts.push({ x: 856, z: fz, ry: Math.PI / 2 });
    }
    for (let fx = 531; fx <= 850; fx += 14) {
        if (Math.abs(fx - 620) < 10 || Math.abs(fx - 750) < 10) continue;
        fencePts.push({ x: fx, z: -170, ry: 0 });
    }
    const fInst = new THREE.InstancedMesh(new THREE.BoxGeometry(13.6, 2.4, 0.24), mats.pole, fencePts.length);
    const wallInst = new THREE.InstancedMesh(new THREE.BoxGeometry(13.8, 0.85, 0.55), mats.concrete, fencePts.length);
    fencePts.forEach((fp, i) => {
        dum.position.set(fp.x, apY + 1.55, fp.z);
        dum.rotation.set(0, fp.ry, 0);
        dum.updateMatrix();
        fInst.setMatrixAt(i, dum.matrix);
        dum.position.set(fp.x, apY + 0.42, fp.z);
        dum.updateMatrix();
        wallInst.setMatrixAt(i, dum.matrix);
    });
    ap.add(fInst, wallInst);

    state.buildings.push(
        { x: 690, z: -286, hw: 166, hd: 0.9 },
        { x: 524, z: -228, hw: 0.9, hd: 58 },
        { x: 856, z: -228, hw: 0.9, hd: 58 },
        { x: 569.5, z: -170, hw: 45.5, hd: 0.9 },
        { x: 685, z: -170, hw: 60.0, hd: 0.9 },
        { x: 805.5, z: -170, hw: 50.5, hd: 0.9 }
    );

    [620, 750].forEach((gx) => {
        const booth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 2.6), termRoofMat);
        booth.position.set(gx - 6.4, apY + 1.4, -170);
        const pilR = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4.6, 1.2), mats.darkConc);
        pilR.position.set(gx + 5.6, apY + 2.3, -170);
        const pilL = pilR.clone(); pilL.position.x = gx - 5.6;
        const arch = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.9, 1.4), new THREE.MeshStandardMaterial({ color: '#0284c7' }));
        arch.position.set(gx, apY + 4.8, -170);
        const gSign = makeSignSprite('🛂 AIRPORT GATE', '#0284c7', '#ffffff');
        mountSignOnPole(ap, gSign, gx, apY + 6.1, -170, apY + 5.2);
        ap.add(booth, pilL, pilR, arch);
        state.buildings.push({ x: gx - 6.0, z: -170, hw: 1.5, hd: 1.5 }, { x: gx + 5.6, z: -170, hw: 0.8, hd: 0.8 });
    });

    addLandmark(690, -182, '🛫 DWEEP INTL AIRPORT', '#0284c7', 'airport', '🛫');
    addLandmark(646, -184, '🎖️ VIP TERMINAL (MISSIONS)', '#eab308', 'vip_air', '🎖️');

    isl.add(ap);
}

export function buildDweepNagarIsland(city) {
    const { mats } = engine;
    const isl = new THREE.Group();
    const detailGrp = new THREE.Group();
    state.islandDetailGroup = detailGrp;

    const addLandmark = (x, z, label, color, type, icon) => {
        const y = getIslandTerrainHeight(x, z);
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(4.2, 5.5, 24),
            new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, y + 0.14, z);
        const sp = makeSignSprite(label, color, '#ffffff');
        mountSignOnPole(isl, sp, x + 4.8, y + 3.2, z, y);
        isl.add(ring);
        state.landmarks.push({ x, z, label, color, type, icon });
    };

    const tGeo = new THREE.PlaneGeometry(460, 540, 100, 112);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position;
    const cols = new Float32Array(pos.count * 3);

    const cWet = new THREE.Color('#6b5a45');
    const cSand = new THREE.Color('#ebd09b');
    const cGrassA = new THREE.Color('#4d8b28');
    const cGrassB = new THREE.Color('#3b6e1c');
    const cGrassLush = new THREE.Color('#65a30d');
    const cRoad = new THREE.Color('#334155');
    const cDirt = new THREE.Color('#9c774d');
    const cApron = new THREE.Color('#475569');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
        const wx = pos.getX(i) + ISLAND_CENTER.x;
        const wz = pos.getZ(i) + (ISLAND_CENTER.z - 55);
        const wy = getIslandTerrainHeight(wx, wz);
        pos.setY(i, wy);

        const relH = wy - RIVER_WATER_Y;
        const n1 = Math.sin(wx * 0.065 + wz * 0.055) * 0.5 + 0.5;
        const n2 = Math.cos(wx * 0.14 - wz * 0.11) * 0.5 + 0.5;
        const blend = n1 * 0.65 + n2 * 0.35;
        if (relH <= 0.22) {
            tmp.copy(cWet).lerp(cSand, clamp((relH + 0.25) / 0.47, 0, 1) * 0.45);
        } else if (relH <= 1.25) {
            const tGrass = clamp((relH - 0.72) / 0.53, 0, 1);
            tmp.copy(cSand).lerp(cGrassA, tGrass);
        } else {
            tmp.copy(cGrassA).lerp(blend > 0.55 ? cGrassLush : cGrassB, blend);
        }

        const inAirportZone = wx >= 505 && wx <= 875 && wz >= -298 && wz <= -155;
        const onMainSpine = wx >= 496 && wx <= 838 && Math.abs(wz - BRIDGE_Z) < 6.4;
        const onNS1 = wz >= -172 && wz <= 132 && Math.abs(wx - 620) < 5.8;
        const onNS2 = wz >= -168 && wz <= 122 && Math.abs(wx - 750) < 5.8;
        if (onMainSpine || onNS1 || onNS2) {
            tmp.copy(cRoad);
        } else if (inAirportZone) {
            tmp.lerp(cApron, 0.72);
        } else if (Math.abs(wz - 45) < 4.2 && wx >= 530 && wx <= 750) {
            tmp.lerp(cDirt, 0.72);
        }

        cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    tGeo.computeVertexNormals();

    const tMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: makeIslandDetailTexture(42, 48),
        roughness: 0.92,
        metalness: 0.02
    });
    const tMesh = new THREE.Mesh(tGeo, tMat);
    tMesh.position.set(ISLAND_CENTER.x, 0, ISLAND_CENTER.z - 55);
    tMesh.receiveShadow = true;
    isl.add(tMesh);

    const rc = document.createElement('canvas');
    rc.width = 512; rc.height = 256;
    const rg = rc.getContext('2d');
    rg.fillStyle = '#2d3748';
    rg.fillRect(0, 0, 512, 256);
    for (let k = 0; k < 1400; k++) {
        const rx = (Math.sin(k * 12.9898) * 43758.5453 % 1 + 1) % 1 * 512;
        const ry = (Math.sin(k * 78.233) * 24634.6345 % 1 + 1) % 1 * 256;
        rg.fillStyle = k % 2 === 0 ? 'rgba(15,23,42,0.28)' : 'rgba(203,213,225,0.1)';
        rg.fillRect(rx, ry, 2, 2);
    }
    rg.fillStyle = '#f8fafc';
    rg.fillRect(0, 14, 512, 6);
    rg.fillRect(0, 236, 512, 6);
    rg.fillStyle = '#facc15';
    rg.fillRect(0, 120, 512, 5);
    rg.fillRect(0, 131, 512, 5);

    const makeAsphaltMat = (repX) => {
        const tex = new THREE.CanvasTexture(rc);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repX, 1);
        tex.colorSpace = THREE.SRGBColorSpace;
        return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
    };
    const curbMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.82 });

    const addRoadStrip = (x1, z1, x2, z2, w, withCurbs = false) => {
        const dx = x2 - x1, dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        const cx = (x1 + x2) / 2;
        const cz = (z1 + z2) / 2;
        const ang = -Math.atan2(dz, dx);

        const rGrp = new THREE.Group();
        rGrp.position.set(cx, 1.565, cz);
        rGrp.rotation.y = ang;

        const rMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(len, w),
            makeAsphaltMat(Math.max(4, Math.round(len / 28)))
        );
        rMesh.rotation.x = -Math.PI / 2;
        rMesh.receiveShadow = true;
        rGrp.add(rMesh);

        if (withCurbs) {
            [-1, 1].forEach((side) => {
                const curb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.2, 0.9), curbMat);
                curb.position.set(0, 0.08, side * (w / 2 + 0.45));
                curb.receiveShadow = true;
                rGrp.add(curb);
            });
        }

        isl.add(rGrp);
    };
    // Seamless main avenue connecting East Island Bridge (x = 499) across the island
    addRoadStrip(499, BRIDGE_Z, 835, BRIDGE_Z, 9.6, true);
    // Split north-south cross roads at BRIDGE_Z ± 4.8 so road surfaces & lines never overlap/flicker at junctions
    addRoadStrip(620, -182, 620, BRIDGE_Z - 4.8, 8.8, true);
    addRoadStrip(620, BRIDGE_Z + 4.8, 620, 128, 8.8, true);
    addRoadStrip(750, -182, 750, BRIDGE_Z - 4.8, 8.8, true);
    addRoadStrip(750, BRIDGE_Z + 4.8, 750, 118, 8.8, true);

    // Bridge-to-island transition threshold apron & crosswalk stripes at x = 502
    const apron = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.14, 13.0), curbMat);
    apron.position.set(500.5, 1.51, BRIDGE_Z);
    apron.receiveShadow = true;
    isl.add(apron);
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc', polygonOffset: true, polygonOffsetFactor: -1 });
    for (let si = -3; si <= 3; si++) {
        const st = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), stripeMat);
        st.rotation.x = -Math.PI / 2;
        st.position.set(506, 1.578, BRIDGE_Z + si * 1.15);
        isl.add(st);
    }

    const treePts = [];
    for (let i = 0; i < 240 && treePts.length < 130; i++) {
        const ang = (i * 2.39996) % (Math.PI * 2);
        const rad = 22 + ((i * 37) % 155);
        const tx = ISLAND_CENTER.x + Math.cos(ang) * rad;
        const tz = ISLAND_CENTER.z + Math.sin(ang) * rad;
        const ty = getIslandTerrainHeight(tx, tz);
        if (ty < 0.7) continue;
        if (Math.abs(tz - BRIDGE_Z) < 11) continue;
        if (Math.abs(tx - 620) < 10 || Math.abs(tx - 750) < 10) continue;
        if (tx >= 725 && tx <= 835 && tz >= -12 && tz <= 32) continue;
        if (Math.hypot(tx - 792, tz + 132) < 20) continue;
        if (Math.hypot(tx - 695, tz + 16) < 26) continue;
        if (Math.hypot(tx - 760, tz - 78) < 18) continue;
        if (Math.hypot(tx - 560, tz + 125) < 18) continue;
        treePts.push({ x: tx, y: ty, z: tz, s: 0.85 + (i % 5) * 0.14, rot: i * 1.1 });
    }
    const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.36, 4.2, 6), mats.wood, treePts.length);
    const crownInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(2.2, 0), new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 }), treePts.length);
    const tDummy = new THREE.Object3D();
    treePts.forEach((tp, idx) => {
        tDummy.position.set(tp.x, tp.y + 2.1 * tp.s, tp.z);
        tDummy.rotation.set(0, tp.rot, 0);
        tDummy.scale.setScalar(tp.s);
        tDummy.updateMatrix();
        trunkInst.setMatrixAt(idx, tDummy.matrix);
        tDummy.position.set(tp.x, tp.y + 4.4 * tp.s, tp.z);
        tDummy.scale.set(tp.s * 1.15, tp.s * 0.85, tp.s * 1.15);
        tDummy.updateMatrix();
        crownInst.setMatrixAt(idx, tDummy.matrix);
    });
    isl.add(trunkInst, crownInst);

    const islLamps = [];
    for (let lx = 520; lx <= 820; lx += 38) islLamps.push({ x: lx, z: BRIDGE_Z - 5.4 });
    for (let lz = -150; lz <= 110; lz += 42) {
        islLamps.push({ x: 620 - 5.0, z: lz });
        islLamps.push({ x: 750 + 5.0, z: lz });
    }
    const islPoleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.11, 4.6, 5), mats.pole, islLamps.length);
    const islHeadInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.16, 0.7), mats.headlight, islLamps.length);
    islLamps.forEach((lp, idx) => {
        const ly = getIslandTerrainHeight(lp.x, lp.z);
        tDummy.position.set(lp.x, ly + 2.3, lp.z);
        tDummy.rotation.set(0, 0, 0);
        tDummy.scale.setScalar(1);
        tDummy.updateMatrix();
        islPoleInst.setMatrixAt(idx, tDummy.matrix);
        tDummy.position.set(lp.x, ly + 4.6, lp.z);
        tDummy.updateMatrix();
        islHeadInst.setMatrixAt(idx, tDummy.matrix);
    });
    isl.add(islPoleInst, islHeadInst);

    [
        { x: 485, z: 55, rot: 0.4 },
        { x: 495, z: 75, rot: -0.3 },
        { x: 390, z: -120, rot: 1.1 },
        { x: 430, z: 95, rot: 0.7 },
        { x: 890, z: 30, rot: -0.9 }
    ].forEach((bp, i) => {
        const boat = new THREE.Group();
        const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 5.6), mats.wood);
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 1.8), new THREE.MeshStandardMaterial({ color: '#0284c7' }));
        cabin.position.set(0, 0.85, -0.8);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.8, 5), mats.bamboo);
        mast.position.set(0, 1.6, 1.0);
        boat.add(hull, cabin, mast);
        boat.position.set(bp.x, RIVER_WATER_Y + 0.15, bp.z);
        boat.rotation.y = bp.rot;
        isl.add(boat);
        state.floatingRiverProps.push({ mesh: boat, baseY: RIVER_WATER_Y + 0.15, phase: i * 1.7 + 0.5 });
    });

    const addIslandBuilding = (x, z, w, h, d, col, roofCol = '#334155', hasCollider = true) => {
        const y = getIslandTerrainHeight(x, z);
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.82 }));
        b.position.set(x, y + h / 2, z); b.castShadow = true; b.receiveShadow = true;
        const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.35, d + 0.5), new THREE.MeshStandardMaterial({ color: roofCol, roughness: 0.75 }));
        r.position.set(x, y + h + 0.15, z);
        isl.add(b, r);
        if (hasCollider) state.buildings.push({ x, z, hw: w / 2 + 0.3, hd: d / 2 + 0.3, topY: y + h });
        return y;
    };

    [
        { x: 525, z: 36, c: '#fb923c' }, { x: 538, z: 42, c: '#38bdf8' },
        { x: 532, z: 58, c: '#fcd34d' }, { x: 548, z: 54, c: '#86efac' }
    ].forEach((hut) => {
        addIslandBuilding(hut.x, hut.z, 5.2, 3.0, 4.4, hut.c, '#78350f');
    });
    addLandmark(535, 48, '🐟 MACHLI BASTI VILLAGE', '#0284c7', 'village', '🐟');

    const islAwning = ['#ef4444', '#f97316', '#16a34a', '#2563eb', '#eab308'];
    const mktY = getIslandTerrainHeight(602, -32);
    const bazaarGrp = new THREE.Group();
    bazaarGrp.position.y = mktY;
    isl.add(bazaarGrp);
    buildOldBazaar(bazaarGrp, 602, -32, islAwning);
    addIslandBuilding(636, -34, 9.5, 4.6, 6.5, '#f59e0b', '#dc2626');
    addIslandBuilding(636, -78, 9.5, 4.6, 6.5, '#93c5fd', '#1e293b');
    addLandmark(620, -56, '🛍️ DWEEP BAZAAR MARKET', '#f97316', 'market', '🛍️');

    const chaiY = addIslandBuilding(592, -70, 5.4, 2.8, 4.2, '#fde047', '#ea580c');
    const dhabaY = addIslandBuilding(635, -14, 8.8, 3.6, 6.4, '#fb7185', '#991b1b');
    const chaiSign = makeSignSprite('☕ THALA CHAI STALL', '#eab308', '#0f172a');
    mountSignOnPole(detailGrp, chaiSign, 592, chaiY + 3.6, -70, chaiY + 2.8);
    const dhabaSign = makeSignSprite('🍛 ISLAND DHABA', '#e11d48', '#ffffff');
    mountSignOnPole(detailGrp, dhabaSign, 635, dhabaY + 4.4, -14, dhabaY + 3.6);

    [
        { x: 648, z: -108, c: '#fda4af' }, { x: 665, z: -108, c: '#93c5fd' },
        { x: 682, z: -108, c: '#86efac' }, { x: 656, z: -126, c: '#fde047' },
        { x: 676, z: -126, c: '#e2e8f0' }
    ].forEach((hm) => {
        const hy = addIslandBuilding(hm.x, hm.z, 7.6, 4.8, 6.8, hm.c, '#475569');
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 8), mats.tire);
        tank.position.set(hm.x + 1.8, hy + 5.5, hm.z - 1.5);
        detailGrp.add(tank);
    });
    addLandmark(665, -115, '🏠 DWEEP COLONY', '#10b981', 'colony', '🏠');

    addIslandBuilding(555, -125, 18, 7.5, 12, '#64748b', '#1e293b');
    addIslandBuilding(572, -128, 8, 5.2, 9, '#94a3b8', '#334155');
    for (let ci = 0; ci < 4; ci++) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 2.4), mats.wood);
        crate.position.set(546 + ci * 4.5, getIslandTerrainHeight(546 + ci * 4.5, -114) + 1.1, -114);
        detailGrp.add(crate);
    }
    addLandmark(560, -125, '📦 ISLAND GODOWN', '#8b5cf6', 'godown', '📦');

    const resY = addIslandBuilding(762, 82, 18, 8.2, 11, '#f8fafc', '#0284c7');
    const pool = new THREE.Mesh(new THREE.BoxGeometry(10, 0.25, 5.5), new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.15 }));
    pool.position.set(762, resY + 0.15, 70);
    detailGrp.add(pool);
    addLandmark(760, 78, '🏨 SAMUDRA RESORT', '#06b6d4', 'resort', '🏨');

    const manY = addIslandBuilding(792, -134, 16, 8.8, 12, '#fef3c7', '#b45309');
    const mPortico = new THREE.Mesh(new THREE.BoxGeometry(7.0, 4.8, 4.0), new THREE.MeshStandardMaterial({ color: '#f8fafc' }));
    mPortico.position.set(792, manY + 2.4, -126.5);
    detailGrp.add(mPortico);
    addLandmark(792, -132, '🏰 RAJA VILLA MANSION', '#eab308', 'mansion', '🏰');

    buildInternationalAirport(isl, detailGrp, addLandmark);

    const hpY = getIslandTerrainHeight(705, 48);
    const hPad = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.0, 0.3, 20), mats.darkConc);
    hPad.position.set(705, hpY + 0.15, 48);
    const hRing = new THREE.Mesh(new THREE.RingGeometry(6.2, 7.0, 20), new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide }));
    hRing.rotation.x = -Math.PI / 2; hRing.position.set(705, hpY + 0.32, 48);
    isl.add(hPad, hRing);
    addLandmark(705, 48, '🚁 DWEEP HELIPAD', '#38bdf8', 'helipad', '🚁');

    [
        { x: 510, z: -22, c: '#ef4444' }, { x: 512, z: -10, c: '#3b82f6' }, { x: 508, z: 2, c: '#facc15' }
    ].forEach((ub) => {
        const uy = getIslandTerrainHeight(ub.x, ub.z);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 5), mats.bamboo);
        pole.position.set(ub.x, uy + 1.2, ub.z);
        const top = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.7, 8), new THREE.MeshStandardMaterial({ color: ub.c }));
        top.position.set(ub.x, uy + 2.4, ub.z);
        detailGrp.add(pole, top);
    });
    addLandmark(515, -15, '🏖️ SUNSET GHAT BEACH', '#eab308', 'beach', '🏖️');

    addIslandBuilding(836, -54, 11, 4.8, 8.5, '#334155', '#7f1d1d');
    addIslandBuilding(826, -38, 7.5, 4.0, 6.0, '#475569', '#1e293b');
    const wTower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.5, 2.6), mats.wood);
    wTower.position.set(822, getIslandTerrainHeight(822, -58) + 3.75, -58);
    isl.add(wTower);
    spawnExplodingBarrel(isl, 825, -48);
    spawnExplodingBarrel(isl, 838, -42);
    addLandmark(832, -48, '☠️ KALA PAHAD HIDEOUT', '#ef4444', 'hideout', '☠️');

    isl.add(detailGrp);
    city.add(isl);
}

