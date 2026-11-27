import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import {
    BRIDGE_Z, BRIDGE_DECK_Y, BRIDGE_W,
    WEST_BRIDGE_Z, WEST_BRIDGE_DECK_Y, WEST_BRIDGE_W,
    RIVER_WATER_Y
} from '../config/constants.js';
import { lerp } from '../utils/Math.js';
import { makeSignSprite, mountSignOnPole } from '../utils/Textures.js';
import { engine } from '../core/State.js';

export function buildMainlandIslandBridge(city) {
    const { mats } = engine;
    const bg = new THREE.Group();
    const z0 = BRIDGE_Z;
    const yDeck = BRIDGE_DECK_Y;
    const yIsland = 1.55;
    const wTotal = BRIDGE_W;
    const wRoad = 9.6;

    const rc = document.createElement('canvas');
    rc.width = 512; rc.height = 256;
    const rg = rc.getContext('2d');
    rg.fillStyle = '#2d3748';
    rg.fillRect(0, 0, 512, 256);
    for (let k = 0; k < 1400; k++) {
        const x = (Math.sin(k * 12.9898) * 43758.5453 % 1 + 1) % 1 * 512;
        const y = (Math.sin(k * 78.233) * 24634.6345 % 1 + 1) % 1 * 256;
        rg.fillStyle = k % 2 === 0 ? 'rgba(15,23,42,0.28)' : 'rgba(203,213,225,0.1)';
        rg.fillRect(x, y, 2, 2);
    }
    rg.fillStyle = '#f8fafc';
    rg.fillRect(0, 14, 512, 6);
    rg.fillRect(0, 236, 512, 6);
    rg.fillStyle = '#facc15';
    rg.fillRect(0, 120, 512, 5);
    rg.fillRect(0, 131, 512, 5);
    const roadTex = new THREE.CanvasTexture(rc);
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.repeat.set(8, 1);
    roadTex.colorSpace = THREE.SRGBColorSpace;
    const bridgeRoadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.84 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 });
    const walkMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.8 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.55, roughness: 0.45 });

    const addSpanSegment = (x1, y1, x2, y2, hasGirder = true) => {
        const dx = x2 - x1, dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const seg = new THREE.Group();
        seg.position.set((x1 + x2) / 2, (y1 + y2) / 2, z0);
        seg.rotation.z = ang;

        const slab = new THREE.Mesh(new THREE.BoxGeometry(len, 0.75, wTotal), deckMat);
        slab.position.y = -0.38; slab.receiveShadow = true;
        const road = new THREE.Mesh(new THREE.PlaneGeometry(len, wRoad), bridgeRoadMat);
        road.rotation.x = -Math.PI / 2; road.position.y = 0.015; road.receiveShadow = true;
        seg.add(slab, road);

        if (hasGirder) {
            const girder = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 6.2), mats.darkConc);
            girder.position.y = -1.15;
            seg.add(girder);
        }

        [-1, 1].forEach((s) => {
            const walk = new THREE.Mesh(new THREE.BoxGeometry(len, 0.28, 1.7), walkMat);
            walk.position.set(0, 0.14, s * 5.65); walk.receiveShadow = true;
            const curb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.42, 0.35), mats.hazard);
            curb.position.set(0, 0.21, s * 4.78);
            const railTop = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.16), railMat);
            railTop.position.set(0, 1.12, s * 6.35);
            const railMid = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.12), railMat);
            railMid.position.set(0, 0.68, s * 6.35);
            seg.add(walk, curb, railTop, railMid);
        });

        bg.add(seg);
    };

    addSpanSegment(280, 0, 315, yDeck, false);
    addSpanSegment(315, yDeck, 465, yDeck, true);
    addSpanSegment(465, yDeck, 500, yIsland, false);

    [322, 355, 390, 425, 458].forEach((px) => {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 10.5), mats.darkConc);
        cap.position.set(px, RIVER_WATER_Y + 0.35, z0);
        [-3.4, 3.4].forEach((pz) => {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, yDeck - RIVER_WATER_Y - 1.0, 10), deckMat);
            col.position.set(px, (yDeck + RIVER_WATER_Y) / 2 - 0.3, z0 + pz);
            bg.add(col);
        });
        const cross = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 10.2), deckMat);
        cross.position.set(px, yDeck - 1.5, z0);
        bg.add(cap, cross);
    });

    [355, 425].forEach((tx) => {
        const towerH = 22.5;
        [-6.4, 6.4].forEach((tz) => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(1.4, towerH, 1.4), walkMat);
            leg.position.set(tx, towerH / 2 - 0.8, z0 + tz); leg.castShadow = true;
            bg.add(leg);

            [-24, -15, 15, 24].forEach((cxOff) => {
                const dx = cxOff;
                const dy = (towerH - 2.5) - yDeck;
                const cLen = Math.hypot(dx, dy);
                const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, cLen, 4), mats.chrome);
                cable.position.set(tx + dx / 2, yDeck + dy / 2 + 0.5, z0 + tz * 0.96);
                cable.rotation.z = Math.atan2(dx, dy);
                bg.add(cable);
            });
        });
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 14.2), walkMat);
        topBeam.position.set(tx, towerH - 1.5, z0);
        const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), mats.redGlow);
        topBeacon.position.set(tx, towerH - 0.5, z0);
        bg.add(topBeam, topBeacon);
    });

    const lampXs = [];
    for (let lx = 290; lx <= 490; lx += 20) lampXs.push(lx);
    const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.11, 4.4, 5), mats.pole, lampXs.length * 2);
    const headInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.16, 0.8), mats.headlight, lampXs.length * 2);
    const dummy = new THREE.Object3D();
    let idx = 0;
    lampXs.forEach((lx) => {
        let ly = yDeck;
        if (lx < 315) ly = ((lx - 280) / 35) * yDeck;
        else if (lx > 465) ly = lerp(yDeck, yIsland, (lx - 465) / 35);
        [-5.8, 5.8].forEach((lz) => {
            dummy.position.set(lx, ly + 2.2, z0 + lz);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            poleInst.setMatrixAt(idx, dummy.matrix);
            dummy.position.set(lx, ly + 4.4, z0 + lz - Math.sign(lz) * 0.45);
            dummy.updateMatrix();
            headInst.setMatrixAt(idx, dummy.matrix);
            idx++;
        });
    });
    bg.add(poleInst, headInst);

    const signM = makeSignSprite('🌉 DWEEP NAGAR BRIDGE →', '#0284c7', '#ffffff');
    mountSignOnPole(bg, signM, 276, 3.8, z0 - 7.5, 0);
    const signI = makeSignSprite('← MAINLAND CITY', '#0284c7', '#ffffff');
    mountSignOnPole(bg, signI, 504, yIsland + 3.8, z0 + 7.5, yIsland);

    city.add(bg);
}

export function buildWestRedTrussBridge(city) {
    const { mats } = engine;
    const bg = new THREE.Group();
    const z0 = WEST_BRIDGE_Z;
    const yDeck = WEST_BRIDGE_DECK_Y;
    const yIsland = 2.1;
    const wTotal = WEST_BRIDGE_W;
    const wRoad = 9.2;

    const rc = document.createElement('canvas');
    rc.width = 512; rc.height = 256;
    const rg = rc.getContext('2d');
    rg.fillStyle = '#1e293b';
    rg.fillRect(0, 0, 512, 256);
    rg.fillStyle = '#f8fafc';
    rg.fillRect(0, 14, 512, 6);
    rg.fillRect(0, 236, 512, 6);
    rg.fillStyle = '#fb923c';
    for (let x = 10; x < 512; x += 48) rg.fillRect(x, 124, 26, 8);
    const roadTex = new THREE.CanvasTexture(rc);
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.repeat.set(8, 1);
    roadTex.colorSpace = THREE.SRGBColorSpace;

    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 });
    const steelRedMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', metalness: 0.45, roughness: 0.5 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 });
    const walkMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.8 });

    const addSeg = (x1, y1, x2, y2, hasTruss = false) => {
        const dx = x2 - x1, dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const seg = new THREE.Group();
        seg.position.set((x1 + x2) / 2, (y1 + y2) / 2, z0);
        seg.rotation.z = ang;

        const slab = new THREE.Mesh(new THREE.BoxGeometry(len, 0.7, wTotal), deckMat);
        slab.position.y = -0.35; slab.receiveShadow = true;
        const road = new THREE.Mesh(new THREE.PlaneGeometry(len, wRoad), roadMat);
        road.rotation.x = -Math.PI / 2; road.position.y = 0.015; road.receiveShadow = true;
        seg.add(slab, road);

        [-1, 1].forEach((s) => {
            const walk = new THREE.Mesh(new THREE.BoxGeometry(len, 0.26, 1.5), walkMat);
            walk.position.set(0, 0.13, s * 5.35);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 0.16), steelRedMat);
            rail.position.set(0, 1.05, s * 6.0);
            const curb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.36, 0.25), steelRedMat);
            curb.position.set(0, 0.18, s * 4.55);
            seg.add(walk, rail, curb);
        });

        if (hasTruss) {
            const trussH = 6.2;
            [-5.9, 5.9].forEach((tz) => {
                const topChord = new THREE.Mesh(new THREE.BoxGeometry(len, 0.45, 0.45), steelRedMat);
                topChord.position.set(0, trussH, tz);
                seg.add(topChord);
                const numBays = 10;
                const bayLen = len / numBays;
                for (let b = 0; b <= numBays; b++) {
                    const bx = -len / 2 + b * bayLen;
                    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, trussH, 0.32), steelRedMat);
                    post.position.set(bx, trussH / 2, tz);
                    seg.add(post);
                    if (b < numBays) {
                        const diagLen = Math.hypot(bayLen, trussH);
                        const diag = new THREE.Mesh(new THREE.BoxGeometry(0.22, diagLen, 0.22), steelRedMat);
                        diag.position.set(bx + bayLen / 2, trussH / 2, tz);
                        diag.rotation.z = (b % 2 === 0 ? 1 : -1) * Math.atan2(bayLen, trussH);
                        seg.add(diag);
                    }
                }
            });
            for (let cx = -len / 2 + 12; cx < len / 2; cx += 15) {
                const brace = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 12.2), steelRedMat);
                brace.position.set(cx, trussH, 0);
                seg.add(brace);
            }
        }
        bg.add(seg);
    };

    addSeg(-500, yIsland, -465, yDeck, false);
    addSeg(-465, yDeck, -315, yDeck, true);
    addSeg(-315, yDeck, -280, 0, false);

    [-458, -420, -390, -360, -322].forEach((px) => {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.3, 10.2), mats.darkConc);
        cap.position.set(px, RIVER_WATER_Y + 0.35, z0);
        const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, yDeck - RIVER_WATER_Y - 0.6, 8.6), deckMat);
        pier.position.set(px, (yDeck + RIVER_WATER_Y) / 2 - 0.2, z0);
        bg.add(cap, pier);
    });

    const lampXs = [];
    for (let lx = -490; lx <= -290; lx += 22) lampXs.push(lx);
    const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 4.2, 5), steelRedMat, lampXs.length * 2);
    const headInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.15, 0.7), mats.amberGlow, lampXs.length * 2);
    const dummy = new THREE.Object3D();
    let idx = 0;
    lampXs.forEach((lx) => {
        let ly = yDeck;
        if (lx > -315) ly = ((-280 - lx) / 35) * yDeck;
        else if (lx < -465) ly = lerp(yDeck, yIsland, (-465 - lx) / 35);
        [-5.5, 5.5].forEach((lz) => {
            dummy.position.set(lx, ly + 2.1, z0 + lz);
            dummy.updateMatrix();
            poleInst.setMatrixAt(idx, dummy.matrix);
            dummy.position.set(lx, ly + 4.2, z0 + lz - Math.sign(lz) * 0.4);
            dummy.updateMatrix();
            headInst.setMatrixAt(idx, dummy.matrix);
            idx++;
        });
    });
    bg.add(poleInst, headInst);

    const signM = makeSignSprite('← PASCHIM TAPU BRIDGE', '#b91c1c', '#ffffff');
    mountSignOnPole(bg, signM, -275, 3.8, z0 + 7.5, 0);
    const signI = makeSignSprite('MAINLAND CITY →', '#b91c1c', '#ffffff');
    mountSignOnPole(bg, signI, -505, yIsland + 3.8, z0 - 7.5, yIsland);

    city.add(bg);
}

