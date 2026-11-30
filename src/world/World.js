import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import {
    ROADS, BILLBOARD_SLOGANS,
    HOSPITAL_POS, POLICE_HQ_POS, PARTY_HQ_POS, VICTORY_STAGE_POS,
    VIDHAN_BHAVAN_POS, METRO_STATION_POS, CRICKET_STADIUM_POS,
    OLD_BAZAAR_POS, CONTAINER_YARD_POS, LAKESIDE_GHAT_POS,
    PETROL_PUMP_POS, PETROL_PUMP2_POS
} from '../config/constants.js';
import { rand, pick } from '../utils/Math.js';
import { makeBillboardTexture, getBuildingFacadeTextures, makeSignSprite, mountSignOnPole } from '../utils/Textures.js';
import { buildBuildingSpatialGrid } from '../systems/Collision.js';
import { engine, state, _tmpCol } from '../core/State.js';
import { spawnBarricade } from './Props.js';
import {
    buildVidhanBhavan, buildMetroStation, buildCricketStadium,
    buildOldBazaar, buildContainerYard, buildLakesideGhat, buildPetrolPump
} from './Landmarks.js';
import { buildRiverSandGhat } from './RiverGhat.js';
import { buildMainlandIslandBridge, buildWestRedTrussBridge } from './Bridges.js';
import { buildDweepNagarIsland } from './EastIsland.js';
import { buildPaschimTapuIsland } from './WestIsland.js';
import { buildSandDumpyard } from '../missions/SandMining.js';
import { buildBribeOffices } from '../missions/BribeOffices.js';
import { buildKabzaPlots } from '../missions/KabzaMission.js';
import { buildPaperLeakSites } from '../missions/PaperLeakMission.js';
import { buildChaiStall } from './ChaiStalls.js';
import { buildRoadsideFootpathShop, registerDestructibleShop } from './DestructibleShops.js';

export function buildMetropolis() {
    const { scene, mats } = engine;
    const old = scene.getObjectByName('CITY_WORLD');
    if (old) scene.remove(old);
    const city = new THREE.Group();
    city.name = 'CITY_WORLD';
    scene.add(city);

    state.buildings = [];
    state.stadiums = [];
    state.flyovers = [];
    state.vendors = [];
    state.barricades = [];
    state.garages = [];
    state.rallies = [];
    state.billboards = [];
    state.landmarks = [];
    state.chaiStalls = [];
    state.destructibleShops = [];
    state.shopDebris = [];
    state.explodingBarrels = [];
    state.swayingTrees = [];

    const awningPalette = ['#ef4444', '#f97316', '#16a34a', '#2563eb', '#eab308'];

    const addLandmarkPad = (pos, label, color, type, icon) => {
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(4.8, 6.2, 28),
            new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pos.x, 0.12, pos.z);
        const sp = makeSignSprite(label, color, '#ffffff');
        mountSignOnPole(city, sp, pos.x + 5.6, 3.35, pos.z, 0);
        city.add(ring);
        state.landmarks.push({ x: pos.x, z: pos.z, label, color, type, icon });
    };

    const _pendingBuildings = [];
    const _pendingTrees = [];
    const _pendingLamps = [];
    let bIdx = 0;
    for (let ix = 0; ix < ROADS.length - 1; ix++) {
        for (let iz = 0; iz < ROADS.length - 1; iz++) {
            const cx = (ROADS[ix] + ROADS[ix + 1]) / 2;
            const cz = (ROADS[iz] + ROADS[iz + 1]) / 2;
            bIdx++;

            if (Math.abs(cx - 0) < 32 && Math.abs(cz - 224) < 32) {
                buildVidhanBhavan(city, cx, cz);
                continue;
            }
            if (Math.abs(cx - (-112)) < 32 && Math.abs(cz - 0) < 32) {
                buildMetroStation(city, cx, cz);
                continue;
            }
            if (Math.abs(cx - 224) < 32 && Math.abs(cz - 0) < 32) {
                continue;
            }
            if (Math.abs(cx - (-56)) < 32 && Math.abs(cz - (-168)) < 32) {
                buildOldBazaar(city, cx, cz, awningPalette);
                continue;
            }
            if (Math.abs(cx - (-224)) < 32 && Math.abs(cz - (-112)) < 32) {
                buildContainerYard(city, cx, cz);
                continue;
            }
            if (Math.abs(cx - 112) < 32 && Math.abs(cz - (-224)) < 32) {
                buildLakesideGhat(city, cx, cz);
                continue;
            }
            if (Math.abs(cx - (-112)) < 32 && Math.abs(cz - 112) < 32) {
                buildPetrolPump(city, cx, cz, 'BHARAT PETROL DEPOT');
                continue;
            }
            if (Math.abs(cx - 224) < 32 && Math.abs(cz - 112) < 32) {
                buildPetrolPump(city, cx, cz, 'INDIAN HIGHWAY OIL');
                continue;
            }
            if ((Math.abs(cx - (-196)) < 20 && Math.abs(cz - (-28)) < 20)
                || (Math.abs(cx - 196) < 20 && Math.abs(cz - (-140)) < 20)) {
                continue;
            }
            if ((Math.abs(cx - 84) < 20 && Math.abs(cz - 28) < 20)
                || (Math.abs(cx - 84) < 20 && Math.abs(cz - (-84)) < 20)
                || (Math.abs(cx - (-84)) < 20 && Math.abs(cz - 84) < 20)) {
                continue;
            }

            const subs = [
                { dx: -9.8, dz: -9.8, w: 14.2, d: 14.2 },
                { dx: 9.8, dz: -9.8, w: 14.2, d: 14.2 },
                { dx: -9.8, dz: 9.8, w: 14.2, d: 14.2 },
                { dx: 9.8, dz: 9.8, w: 14.2, d: 14.2 }
            ];

            subs.forEach((s, si) => {
                const bx = cx + s.dx, bz = cz + s.dz;
                const isCore = Math.abs(bx) < 120 && Math.abs(bz) < 120;
                const h = rand(9, 22) + (isCore ? 10 : 0);
                _pendingBuildings.push({ bx, bz, w: s.w, h, d: s.d, fi: (bIdx * 3 + si) % 3 });
                state.buildings.push({ x: bx, z: bz, hw: s.w / 2 + 0.25, hd: s.d / 2 + 0.25 });
            });

            _pendingTrees.push({
                tx: cx - 18.2, tz: cz - 18.2,
                scale: rand(0.85, 1.25),
                rotY: rand(0, Math.PI * 2),
                colIdx: bIdx
            });
            _pendingLamps.push({ lx: cx + 18.2, lz: cz + 18.2 });

            if (bIdx === 18 || bIdx === 34 || bIdx === 50) {
                buildChaiStall(city, cx - 18.4, cz + 18.4, -Math.PI * 0.25);
            } else if (bIdx === 12 || bIdx === 28 || bIdx === 44) {
                const shopTypes = ['veg', 'fruit', 'pan', 'kiosk', 'tin', 'tent', 'brick'];
                const sType = shopTypes[bIdx % shopTypes.length];
                buildRoadsideFootpathShop(city, sType, cx - 18.4, cz + 18.4, -Math.PI * 0.25);
            }

            if (bIdx % 2 === 1) {
                const sl = BILLBOARD_SLOGANS[bIdx % BILLBOARD_SLOGANS.length];
                const bbx = cx + 18.0, bbz = cz - 18.0;
                const bg = new THREE.Group();
                bg.position.set(bbx, 0, bbz);
                bg.rotation.y = Math.PI * 0.25;
                const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 8.2, 6), mats.pole);
                pL.position.set(-3.2, 4.1, 0);
                const pR = pL.clone(); pR.position.x = 3.2;
                const tex = makeBillboardTexture(sl.top, sl.bot, sl.bg, sl.fg);
                const bMat = new THREE.MeshLambertMaterial({ map: tex });
                const board = new THREE.Mesh(new THREE.BoxGeometry(8.6, 4.3, 0.36), [mats.pole, mats.pole, mats.pole, mats.pole, bMat, bMat]);
                board.position.y = 7.6;
                bg.add(pL, pR, board);
                city.add(bg);
                state.billboards.push({ group: bg, board, bMat, x: bbx, z: bbz, flipped: false, slogan: sl });
            }
        }
    }

    const facades = getBuildingFacadeTextures();
    const bldgUnitGeo = new THREE.BoxGeometry(1, 1, 1);
    const dummyObj = new THREE.Object3D();
    for (let fi = 0; fi < 3; fi++) {
        const groupList = _pendingBuildings.filter(b => b.fi === fi);
        if (groupList.length === 0) continue;
        const fTex = facades[fi % facades.length].map;
        const fMat = new THREE.MeshLambertMaterial({ map: fTex });
        const inst = new THREE.InstancedMesh(bldgUnitGeo, fMat, groupList.length);
        inst.castShadow = false;
        inst.receiveShadow = false;
        groupList.forEach((b, idx) => {
            dummyObj.position.set(b.bx, b.h / 2, b.bz);
            dummyObj.rotation.set(0, 0, 0);
            dummyObj.scale.set(b.w, b.h, b.d);
            dummyObj.updateMatrix();
            inst.setMatrixAt(idx, dummyObj.matrix);
        });
        city.add(inst);
    }
    if (_pendingBuildings.length > 0) {
        const roofInst = new THREE.InstancedMesh(bldgUnitGeo, mats.darkConc, _pendingBuildings.length);
        roofInst.castShadow = false;
        roofInst.receiveShadow = false;
        const shadowPlaneGeo = new THREE.PlaneGeometry(1, 1);
        shadowPlaneGeo.rotateX(-Math.PI / 2);
        const shadowMat = new THREE.MeshBasicMaterial({ color: '#090d16', transparent: true, opacity: 0.22, depthWrite: false });
        const shadowInst = new THREE.InstancedMesh(shadowPlaneGeo, shadowMat, _pendingBuildings.length);
        _pendingBuildings.forEach((b, idx) => {
            dummyObj.position.set(b.bx, b.h + 0.25, b.bz);
            dummyObj.rotation.set(0, 0, 0);
            dummyObj.scale.set(b.w + 0.55, 0.5, b.d + 0.55);
            dummyObj.updateMatrix();
            roofInst.setMatrixAt(idx, dummyObj.matrix);

            dummyObj.position.set(b.bx, 0.03, b.bz);
            dummyObj.scale.set(b.w + 2.2, 1, b.d + 2.2);
            dummyObj.updateMatrix();
            shadowInst.setMatrixAt(idx, dummyObj.matrix);
        });
        city.add(roofInst, shadowInst);
    }

    if (_pendingTrees.length > 0) {
        const trunkGeo = new THREE.CylinderGeometry(0.24, 0.48, 3.4, 6);
        trunkGeo.translate(0, 1.7, 0);
        const trunkMat = new THREE.MeshLambertMaterial({ color: '#854d0e' });
        const canopyGeo = new THREE.IcosahedronGeometry(2.25, 1);
        canopyGeo.scale(1.1, 0.85, 1.1);
        canopyGeo.translate(0, 4.3, 0);
        const canopyMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });

        const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, _pendingTrees.length);
        const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, _pendingTrees.length);
        const leafCols = ['#15803d', '#657c3a', '#4d7c0f', '#84cc16', '#166534'];

        _pendingTrees.forEach((t, idx) => {
            dummyObj.position.set(t.tx, 0, t.tz);
            dummyObj.rotation.set(0, t.rotY, 0);
            dummyObj.scale.setScalar(t.scale);
            dummyObj.updateMatrix();
            trunkInst.setMatrixAt(idx, dummyObj.matrix);
            canopyInst.setMatrixAt(idx, dummyObj.matrix);
            _tmpCol.set(leafCols[t.colIdx % leafCols.length]);
            canopyInst.setColorAt(idx, _tmpCol);
        });
        city.add(trunkInst, canopyInst);
    }

    if (_pendingLamps.length > 0) {
        const poleGeo = new THREE.CylinderGeometry(0.12, 0.18, 7.4, 5);
        poleGeo.translate(0, 3.7, 0);
        const headGeo = new THREE.BoxGeometry(0.95, 0.22, 0.36);
        headGeo.translate(-0.55, 7.28, 0);
        const poleInst = new THREE.InstancedMesh(poleGeo, mats.pole, _pendingLamps.length);
        const headInst = new THREE.InstancedMesh(headGeo, mats.headlight, _pendingLamps.length);
        _pendingLamps.forEach((l, idx) => {
            dummyObj.position.set(l.lx, 0, l.lz);
            dummyObj.rotation.set(0, 0, 0);
            dummyObj.scale.setScalar(1);
            dummyObj.updateMatrix();
            poleInst.setMatrixAt(idx, dummyObj.matrix);
            headInst.setMatrixAt(idx, dummyObj.matrix);
        });
        city.add(poleInst, headInst);
    }

    const rBase = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 0.85, 18), mats.hazard);
    rBase.position.set(0, 0.42, 0);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 6.2, 10), mats.concrete);
    pillar.position.set(0, 3.6, 0); pillar.castShadow = true;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 10), mats.gold);
    dome.position.set(0, 7.2, 0);
    city.add(rBase, pillar, dome);
    state.buildings.push({ x: 0, z: 0, hw: 4.8, hd: 4.8 });

    addLandmarkPad(HOSPITAL_POS, '🏥 CIVIL HOSPITAL', '#dc2626', 'hospital', '🏥');
    addLandmarkPad(POLICE_HQ_POS, '🚓 POLICE HQ', '#2563eb', 'police', '🚓');
    addLandmarkPad(PARTY_HQ_POS, '🏛️ PARTY HQ', '#1d4ed8', 'party', '🏛️');
    addLandmarkPad(VICTORY_STAGE_POS, '🏆 MUNICIPAL HQ', '#ff7a18', 'victory', '🏆');
    addLandmarkPad(VIDHAN_BHAVAN_POS, '🏛️ VIDHAN BHAVAN', '#eab308', 'vidhan', '🏛️');
    addLandmarkPad(METRO_STATION_POS, '🚊 RAJDHANI METRO', '#0284c7', 'metro', '🚊');
    buildCricketStadium(city, CRICKET_STADIUM_POS.x, CRICKET_STADIUM_POS.z);
    addLandmarkPad(CRICKET_STADIUM_POS, '🏏 THALA STADIUM', '#15803d', 'stadium', '🏏');
    addLandmarkPad(OLD_BAZAAR_POS, '🛍️ CHANDNI CHOWK', '#f97316', 'bazaar', '🛍️');
    addLandmarkPad(CONTAINER_YARD_POS, '📦 CONTAINER YARD', '#8b5cf6', 'yard', '📦');
    addLandmarkPad(LAKESIDE_GHAT_POS, '🛕 SHIV LAKESIDE GHAT', '#06b6d4', 'ghat', '🛕');
    addLandmarkPad(PETROL_PUMP_POS, '⛽ BHARAT PETROL PUMP', '#e11d48', 'fuel', '⛽');
    addLandmarkPad(PETROL_PUMP2_POS, '⛽ INDIAN OIL DEPOT', '#ea580c', 'fuel', '⛽');

    [
        { x: -112, z: -84 }, { x: 112, z: -84 },
        { x: -112, z: 84 }, { x: 112, z: 84 }
    ].forEach((gp) => {
        const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.6, 20), new THREE.MeshBasicMaterial({ color: '#22c55e', side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(gp.x, 0.12, gp.z);
        const sp = makeSignSprite('🔧 REPAIR ₹300', '#16a34a', '#ffffff');
        mountSignOnPole(city, sp, gp.x + 4.4, 3.1, gp.z, 0);
        city.add(ring);
        state.garages.push({ x: gp.x, z: gp.z, r: 5.4, cd: 0 });
    });

    const flyoverAssets = (() => {
        const roadC = document.createElement('canvas');
        roadC.width = 512; roadC.height = 256;
        const rg = roadC.getContext('2d');
        rg.fillStyle = '#334155';
        rg.fillRect(0, 0, 512, 256);
        for (let k = 0; k < 1800; k++) {
            const x = (Math.sin(k * 12.9898) * 43758.5453 % 1 + 1) % 1 * 512;
            const y = (Math.sin(k * 78.233) * 24634.6345 % 1 + 1) % 1 * 256;
            rg.fillStyle = k % 2 === 0 ? 'rgba(15,23,42,0.28)' : 'rgba(203,213,225,0.12)';
            rg.fillRect(x, y, 2, 2);
        }
        rg.fillStyle = '#facc15';
        rg.fillRect(0, 18, 512, 8);
        rg.fillRect(0, 230, 512, 8);
        rg.fillStyle = '#f8fafc';
        for (let x = 12; x < 512; x += 56) {
            rg.fillRect(x, 124, 30, 8);
        }
        const roadTex = new THREE.CanvasTexture(roadC);
        roadTex.wrapS = THREE.RepeatWrapping;
        roadTex.repeat.set(2, 1);
        roadTex.colorSpace = THREE.SRGBColorSpace;

        const signC = document.createElement('canvas');
        signC.width = 512; signC.height = 128;
        const sg = signC.getContext('2d');
        sg.fillStyle = '#0369a1';
        sg.fillRect(0, 0, 512, 128);
        sg.strokeStyle = '#ffffff';
        sg.lineWidth = 6;
        sg.strokeRect(6, 6, 500, 116);
        sg.fillStyle = '#facc15';
        sg.fillRect(14, 14, 484, 38);
        sg.fillStyle = '#0f172a';
        sg.font = '900 22px "Segoe UI", sans-serif';
        sg.textAlign = 'center';
        sg.fillText('⚠ FLYOVER UNDER CONSTRUCTION ⚠', 256, 41);
        sg.fillStyle = '#ffffff';
        sg.font = 'bold 26px "Segoe UI", sans-serif';
        sg.fillText('SLOW • RAMP AHEAD • MIND THE GAP', 256, 94);
        const signTex = new THREE.CanvasTexture(signC);
        signTex.colorSpace = THREE.SRGBColorSpace;

        return {
            asphaltMat: new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 }),
            girderMat: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.88 }),
            barrierMat: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.78 }),
            signMat: new THREE.MeshStandardMaterial({ map: signTex, emissive: '#0c4a6e', emissiveIntensity: 0.25, roughness: 0.45 })
        };
    })();

    [
        { id: 0, name: 'North Ring Flyover', x: -56, z: -168, axis: 'x' },
        { id: 1, name: 'IT Corridor Overpass', x: 168, z: -56, axis: 'z' },
        { id: 2, name: 'South Market Flyover', x: -56, z: 168, axis: 'x' },
        { id: 3, name: 'West Metro Overpass', x: -168, z: 56, axis: 'z' },
        { id: 4, name: 'East Expressway Flyover', x: 56, z: -112, axis: 'x' }
    ].forEach((fc) => {
        const fg = new THREE.Group();
        fg.position.set(fc.x, 0, fc.z);
        if (fc.axis === 'z') fg.rotation.y = Math.PI / 2;

        const deckY = 5.0, deckLen = 22, rampLen = 17, deckW = 8.4;

        const deck = new THREE.Mesh(new THREE.BoxGeometry(deckLen, 0.75, deckW), flyoverAssets.girderMat);
        deck.position.set(3, deckY - 0.38, 0); deck.castShadow = true; deck.receiveShadow = true;
        const deckTop = new THREE.Mesh(new THREE.PlaneGeometry(deckLen, deckW - 0.8), flyoverAssets.asphaltMat);
        deckTop.rotation.x = -Math.PI / 2;
        deckTop.position.set(3, deckY + 0.015, 0); deckTop.receiveShadow = true;
        fg.add(deck, deckTop);

        const spine = new THREE.Mesh(new THREE.BoxGeometry(deckLen - 0.6, 0.55, 4.4), mats.darkConc);
        spine.position.set(3, deckY - 0.95, 0); spine.castShadow = true;
        fg.add(spine);

        [-deckW / 2 + 0.25, deckW / 2 - 0.25].forEach((bz) => {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(deckLen, 0.78, 0.45), flyoverAssets.barrierMat);
            wall.position.set(3, deckY + 0.38, bz); wall.castShadow = true;
            const cap = new THREE.Mesh(new THREE.BoxGeometry(deckLen, 0.14, 0.5), mats.hazard);
            cap.position.set(3, deckY + 0.78, bz);
            fg.add(wall, cap);
        });

        const lipBeam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, deckW + 0.2), mats.pole);
        lipBeam.position.set(3 + deckLen / 2, deckY - 0.35, 0);
        fg.add(lipBeam);
        for (let rz = -3.6; rz <= 3.6; rz += 0.9) {
            const len = 2.6 + ((Math.abs(rz * 10) % 3) * 0.65);
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, len, 5), mats.rebar);
            rod.rotation.z = Math.PI / 2 + (rz % 2 === 0 ? 0.04 : -0.05);
            rod.position.set(3 + deckLen / 2 + len * 0.45, deckY - 0.28, rz);
            fg.add(rod);
        }
        [-3.7, 3.7].forEach((bz) => {
            const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), mats.amberGlow);
            beacon.position.set(3 + deckLen / 2 - 0.2, deckY + 1.0, bz);
            fg.add(beacon);
        });

        const rampAngle = Math.atan2(deckY, rampLen);
        const rampHyp = Math.hypot(deckY, rampLen);
        const rampCenterX = 3 - deckLen / 2 - rampLen / 2;
        const rampGroup = new THREE.Group();
        rampGroup.position.set(rampCenterX, deckY / 2, 0);
        rampGroup.rotation.z = rampAngle;

        const ramp = new THREE.Mesh(new THREE.BoxGeometry(rampHyp, 0.65, deckW), mats.darkConc);
        ramp.position.y = -0.32; ramp.castShadow = true; ramp.receiveShadow = true;
        const rampTop = new THREE.Mesh(new THREE.PlaneGeometry(rampHyp, deckW - 0.8), flyoverAssets.asphaltMat);
        rampTop.rotation.x = -Math.PI / 2; rampTop.position.y = 0.015; rampTop.receiveShadow = true;
        rampGroup.add(ramp, rampTop);

        [-deckW / 2 + 0.25, deckW / 2 - 0.25].forEach((bz) => {
            const rWall = new THREE.Mesh(new THREE.BoxGeometry(rampHyp, 0.72, 0.42), flyoverAssets.barrierMat);
            rWall.position.set(0, 0.35, bz); rWall.castShadow = true;
            const rCap = new THREE.Mesh(new THREE.BoxGeometry(rampHyp, 0.14, 0.46), mats.hazard);
            rCap.position.set(0, 0.72, bz);
            rampGroup.add(rWall, rCap);
        });
        fg.add(rampGroup);

        [-6, 10].forEach((px) => {
            [-4.2, 4.2].forEach((pz) => {
                const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 1.6), mats.darkConc);
                base.position.set(px, 0.3, pz);
                const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, deckY - 1.1, 1.15), mats.hazard);
                col.position.set(px, (deckY - 1.1) / 2 + 0.3, pz); col.castShadow = true;
                fg.add(base, col);

                const wx = fc.axis === 'x' ? fc.x + px : fc.x + pz;
                const wz = fc.axis === 'x' ? fc.z + pz : fc.z - px;
                state.buildings.push({ x: wx, z: wz, hw: 0.75, hd: 0.75 });
            });
            const pierCap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, deckW + 1.2), flyoverAssets.girderMat);
            pierCap.position.set(px, deckY - 0.95, 0); pierCap.castShadow = true;
            fg.add(pierCap);
        });

        [-3, 5, 12].forEach((lx) => {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.8, 6), mats.pole);
            pole.position.set(lx, deckY + 2.4, -deckW / 2 + 0.25);
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 1.5), mats.pole);
            arm.position.set(lx, deckY + 4.25, -deckW / 2 + 0.9);
            const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.65), mats.headlight);
            lamp.position.set(lx, deckY + 4.18, -deckW / 2 + 1.5);
            fg.add(pole, arm, lamp);
        });

        [-deckW / 2 + 0.25, deckW / 2 - 0.25].forEach((gz) => {
            const gPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.4, 6), mats.pole);
            gPost.position.set(-7.5, deckY + 2.6, gz);
            fg.add(gPost);
        });
        const gantryBeam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, deckW), mats.pole);
        gantryBeam.position.set(-7.5, deckY + 4.7, 0);
        const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.55, 6.2), flyoverAssets.signMat);
        signBoard.position.set(-7.5, deckY + 4.7, 0);
        fg.add(gantryBeam, signBoard);

        [-deckW / 2 + 0.4, deckW / 2 - 0.4].forEach((cz) => {
            [-25.5, -23.5].forEach((cx) => {
                const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.72, 8), mats.cone);
                cone.position.set(cx, 0.36, cz);
                fg.add(cone);
            });
        });

        city.add(fg);
        state.flyovers.push({ ...fc, deckY, deckLen, rampLen, deckW });
    });

    [
        { hx: -47, hz: -46, bx: -56, bz: -46, label: 'CHAI' },
        { hx: 47, hz: 46, bx: 56, bz: 46, label: 'CHAAT' },
        { hx: -103, hz: 10, bx: -112, bz: 10, label: 'JUICE' },
        { hx: -159, hz: -102, bx: -168, bz: -102, label: 'PANIPURI' }
    ].forEach((vs) => {
        const g = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.05, 1.65), mats.wood);
        box.position.y = 0.85; box.castShadow = true;
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.24, 2.1), new THREE.MeshStandardMaterial({ color: pick(awningPalette) }));
        roof.position.y = 2.5; roof.castShadow = true;
        const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.65, 5), mats.pole);
        p1.position.set(-1.05, 1.65, -0.68);
        const p2 = p1.clone(); p2.position.x = 1.05;
        const p3 = p1.clone(); p3.position.z = 0.68;
        const p4 = p2.clone(); p4.position.z = 0.68;
        const tag = makeSignSprite(`🛒 ${vs.label}`, '#f97316', '#ffffff');
        tag.scale.set(3.2, 0.85, 1);
        mountSignOnPole(g, tag, 0, 3.05, 0, 2.55);
        g.add(box, roof, p1, p2, p3, p4);
        g.position.set(vs.hx, 0, vs.hz);
        city.add(g);
        const vendorEntry = {
            mesh: g, homeX: vs.hx, homeZ: vs.hz, blockX: vs.bx, blockZ: vs.bz,
            x: vs.hx, z: vs.hz, label: vs.label, blockingTimer: 0, knockedTimer: 0, destroyed: false
        };
        state.vendors.push(vendorEntry);
        registerDestructibleShop({
            id: `vendor_${vs.label}_${Math.round(vs.hx)}_${Math.round(vs.hz)}`,
            type: 'vendor',
            x: vs.hx, z: vs.hz,
            hw: 1.25, hd: 0.85,
            group: g,
            parts: { counter: box, roof, poles: [p1, p2, p3, p4] },
            onDestroy: () => {
                vendorEntry.destroyed = true;
                vendorEntry.blockingTimer = 0;
            }
        });
    });

    buildRiverSandGhat(city);
    buildMainlandIslandBridge(city);
    buildDweepNagarIsland(city);
    buildWestRedTrussBridge(city);
    buildPaschimTapuIsland(city);
    buildSandDumpyard(city);
    buildBribeOffices(city);
    buildKabzaPlots(city);
    buildPaperLeakSites(city);
    buildBuildingSpatialGrid();

    const cloudGeo = new THREE.DodecahedronGeometry(14, 1);
    const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.78 });
    const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, 48);
    const cDum = new THREE.Object3D();
    for (let i = 0; i < 48; i++) {
        const cx = -750 + ((i * 217) % 1650);
        const cz = -380 + ((i * 149) % 760);
        const cy = 95 + (i % 6) * 24;
        cDum.position.set(cx, cy, cz);
        cDum.scale.set(1.6 + (i % 3) * 0.6, 0.48, 1.1 + (i % 2) * 0.5);
        cDum.rotation.y = i * 0.7;
        cDum.updateMatrix();
        cloudInst.setMatrixAt(i, cDum.matrix);
    }
    city.add(cloudInst);

    [
        { x: 0, z: -48, rot: 0 }, { x: 0, z: 48, rot: 0 },
        { x: -48, z: 0, rot: Math.PI / 2 }, { x: 48, z: 0, rot: Math.PI / 2 },
        { x: -112, z: -48, rot: 0 }, { x: 112, z: 48, rot: 0 },
        { x: -168, z: -104, rot: 0 }, { x: 168, z: 104, rot: 0 },
        { x: -104, z: 168, rot: Math.PI / 2 }, { x: 104, z: -168, rot: Math.PI / 2 }
    ].forEach((bs) => spawnBarricade(city, bs.x, bs.z, bs.rot));
}

