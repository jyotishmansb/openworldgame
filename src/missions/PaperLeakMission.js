import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { PRINT_PRESS_POS, COACHING_POS, ROADS, WORLD_HALF, RIVER_WATER_Y } from '../config/constants.js';
import { clamp, dist2D, rand, pick } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, setNews, spawnComicPopup } from '../ui/Notifications.js';
import { makeBillboardTexture, makeSignSprite, mountSignOnPole } from '../utils/Textures.js';
import { createHumanRig } from '../entities/HumanRig.js';
import { spawnVehicle } from '../entities/VehicleManager.js';
import { spawnNpc } from '../npc/NPCManager.js';
import { spawnBarricade } from '../world/Props.js';
import { pointInsideBuilding } from '../systems/Collision.js';
import { canStartMission } from '../police/WantedSystem.js';
import { engine, state } from '../core/State.js';

const PAPER_ALLOWED_VEHICLES = new Set(['car', 'police', 'taxi', 'ambassador', 'sport', 'truck', 'tipper', 'bus', 'jcb']);

function isAllowedPaperVehicle(p) {
    return !!(p && p.vehicle && !p.aircraft && PAPER_ALLOWED_VEHICLES.has(p.vehicle.kind));
}

export const MEDIA_INCIDENT_WEIGHTS = {
    MINOR_COLLISION: 5,
    MAJOR_COLLISION: 15,
    PUBLIC_FIGHT: 25,
    SHOOTING: 40,
    FIGHTING_POLICE: 50,
    EXPLOSION: 45,
    JOURNALIST_RECORD: 20
};

export const COLLECTOR_LOCATIONS = [
    { id: 'east_parking', name: 'East Stadium Outer Lot', x: 177.8, z: 46.2, roadX: 168, roadZ: 56 },
    { id: 'south_east_road', name: 'South-East Ring Roadside', x: 121.8, z: 214.2, roadX: 112, roadZ: 224 },
    { id: 'east_tea_stall', name: 'East Highway Tea Corner', x: 214.2, z: -121.8, roadX: 224, roadZ: -112 },
    { id: 'north_east_alley', name: 'North-East Back Alley', x: 158.2, z: -214.2, roadX: 168, roadZ: -224 },
    { id: 'far_east_depot', name: 'East Highway Depot', x: 233.8, z: 121.8, roadX: 224, roadZ: 112 },
    { id: 'south_east_bazaar', name: 'South-East Market Lane', x: 177.8, z: 177.8, roadX: 168, roadZ: 168 },
    { id: 'north_ghat_lane', name: 'Lakeside Back Lane (North)', x: 65.8, z: -214.2, roadX: 56, roadZ: -224 },
    { id: 'south_vip_lane', name: 'South Outer Ring Corner', x: 46.2, z: 214.2, roadX: 56, roadZ: 224 }
];

function nearestRoadVal(val) {
    let best = ROADS[0], bestD = Math.abs(val - ROADS[0]);
    for (let i = 1; i < ROADS.length; i++) {
        const d = Math.abs(val - ROADS[i]);
        if (d < bestD) { bestD = d; best = ROADS[i]; }
    }
    return best;
}

export function buildRoadGpsRoute(fromX, fromZ, toLoc) {
    const sx = nearestRoadVal(fromX);
    const sz = nearestRoadVal(fromZ);
    const gx = toLoc.roadX;
    const gz = toLoc.roadZ;

    const startIx = ROADS.indexOf(sx);
    const startIz = ROADS.indexOf(sz);
    const goalIx = ROADS.indexOf(gx);
    const goalIz = ROADS.indexOf(gz);

    const route = [];
    if (startIx !== -1 && startIz !== -1 && goalIx !== -1 && goalIz !== -1) {
        const key = (ix, iz) => ix * 16 + iz;
        const q = [[startIx, startIz]];
        const prev = new Map();
        prev.set(key(startIx, startIz), null);
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        while (q.length > 0) {
            const [cx, cz] = q.shift();
            if (cx === goalIx && cz === goalIz) break;
            for (const [dx, dz] of dirs) {
                const nx = cx + dx, nz = cz + dz;
                if (nx < 0 || nx >= ROADS.length || nz < 0 || nz >= ROADS.length) continue;
                const k = key(nx, nz);
                if (!prev.has(k)) {
                    prev.set(k, [cx, cz]);
                    q.push([nx, nz]);
                }
            }
        }
        const pathNodes = [];
        let cur = [goalIx, goalIz];
        while (cur) {
            pathNodes.push({ x: ROADS[cur[0]], z: ROADS[cur[1]] });
            cur = prev.get(key(cur[0], cur[1]));
        }
        pathNodes.reverse();
        for (const n of pathNodes) route.push(n);
    } else {
        route.push({ x: sx, z: sz }, { x: gx, z: gz });
    }
    route.push({ x: toLoc.x, z: toLoc.z });
    return route;
}

function selectRandomCollectorLocation(excludeId = null, refX = PRINT_PRESS_POS.x, refZ = PRINT_PRESS_POS.z, minDist = 280) {
    const pool = COLLECTOR_LOCATIONS.filter(l =>
        l.id !== excludeId
        && dist2D(l.x, l.z, refX, refZ) >= minDist
        && !pointInsideBuilding(l.x, l.z, 1.2)
    );
    if (pool.length > 0) return pick(pool);
    const fallback = COLLECTOR_LOCATIONS.filter(l => l.id !== excludeId);
    return pick(fallback.length > 0 ? fallback : COLLECTOR_LOCATIONS);
}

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

    const pressPlinth = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.45, 10.0), mats.darkConc);
    pressPlinth.position.set(0, 0.22, -6.5); pressPlinth.receiveShadow = true;
    const loadingApron = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.12, 3.4), mats.concrete);
    loadingApron.position.set(0, 0.06, -0.4); loadingApron.receiveShadow = true;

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

    const pressBbTex = makeBillboardTexture('STATE PRINTING PRESS', 'CONFIDENTIAL • EXAM PAPERS', '#4c1d95', '#fef08a');
    const pressBoard = new THREE.Mesh(new THREE.BoxGeometry(10.4, 2.35, 0.24), new THREE.MeshLambertMaterial({ map: pressBbTex }));
    pressBoard.position.set(0, 6.05, -1.85);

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

    const pressSign = makeSignSprite('🖨️ PRINTING PRESS', '#7c3aed', '#fef08a');
    pressSign.scale.multiplyScalar(1.45);
    mountSignOnPole(pGrp, pressSign, 0, 11.2, -2.1, 10.2);

    pGrp.add(pressPlinth, loadingApron, pressBody, pressWainscot, pressBand, pressGoldTrim, pressRoof, shutter, dockCanopy, dockCanopyTrim, pressBoard, pressRing, crate, paperBundle);
    city.add(pGrp);
    state.buildings.push({ x: px, z: pz - 6.5, hw: 6.2, hd: 4.7 });

    // Keep Coaching Center building landmark in the world, without making it the Paper Leak delivery target
    const cx = COACHING_POS.x, cz = COACHING_POS.z;
    const cGrp = new THREE.Group();
    cGrp.position.set(cx, 0, cz);
    const coachBlue = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.55 });
    const coachWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    const coachYellow = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });
    const coachBody = new THREE.Mesh(new THREE.BoxGeometry(13.6, 10.2, 9.6), coachWhite);
    coachBody.position.set(0, 5.1, -6.0); coachBody.castShadow = true;
    const coachTrim = new THREE.Mesh(new THREE.BoxGeometry(14.0, 1.2, 10.0), coachBlue);
    coachTrim.position.set(0, 9.8, -6.0);
    const coachBand = new THREE.Mesh(new THREE.BoxGeometry(14.1, 0.55, 10.1), coachYellow);
    coachBand.position.set(0, 9.0, -6.0);
    const cBbTex = makeBillboardTexture('COACHING CENTER', 'AIR-1 GUARANTEED!', '#1e40af', '#facc15');
    const cBbBoard = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.2, 0.28), new THREE.MeshLambertMaterial({ map: cBbTex }));
    cBbBoard.position.set(0, 12.2, -2.4);
    cGrp.add(coachBody, coachTrim, coachBand, cBbBoard);
    city.add(cGrp);
    state.buildings.push({ x: cx, z: cz - 6.0, hw: 7.0, hd: 5.0 });

    state.paperSites = {
        pressX: px, pressZ: pz + 3.5, pressR: 11.5, paperBundle
    };
}

function spawnCollectorAt(loc) {
    const { scene } = engine;
    const pl = state.paperLeak;
    if (!pl) return;
    if (pl.collectorGrp) scene.remove(pl.collectorGrp);

    const grp = new THREE.Group();
    grp.position.set(loc.x, 0, loc.z);

    const ring = new THREE.Mesh(
        new THREE.RingGeometry(4.5, 6.0, 24),
        new THREE.MeshBasicMaterial({ color: '#22c55e', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.14;

    const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(1.2, 2.4, 72, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
    );
    beacon.position.y = 36;

    const rig = createHumanRig({
        shirt: '#1e293b',
        pants: '#0f172a',
        vest: '#334155',
        glasses: true,
        mustache: true,
        role: 'collector',
        scale: 1.02
    });
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.18), new THREE.MeshLambertMaterial({ color: '#78350f' }));
    bag.position.set(0, -0.45, 0.12);
    rig.armL.add(bag);

    const tag = makeSignSprite('🕵️ PAPER COLLECTOR [E]', '#15803d', '#fef08a');
    tag.scale.set(4.6, 1.2, 1);
    tag.position.set(0, 3.6, 0);
    grp.add(ring, beacon, rig.root, tag);
    scene.add(grp);

    pl.collectorGrp = grp;
    pl.collectorRig = rig;
    pl.collectorBeacon = beacon;
}

function spawnPaperJournalists(nearMeetingLoc = null) {
    const pl = state.paperLeak;
    if (!pl) return;
    const { scene } = engine;
    const spots = [
        { x: -112, z: -56 },
        { x: -56, z: -112 },
        { x: 56, z: -112 },
        { x: 112, z: 56 }
    ];
    if (nearMeetingLoc) {
        spots.push({
            x: clamp(nearMeetingLoc.x + 14, -WORLD_HALF + 16, WORLD_HALF - 16),
            z: clamp(nearMeetingLoc.z + 12, -WORLD_HALF + 16, WORLD_HALF - 16)
        });
    }
    for (const sp of spots) {
        const rig = createHumanRig({
            shirt: '#f8fafc',
            pants: '#1e293b',
            vest: '#0284c7',
            glasses: true,
            role: 'journalist',
            scale: 0.96
        });
        const cam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.34), new THREE.MeshLambertMaterial({ color: '#0f172a' }));
        cam.position.set(0, -0.35, 0.25);
        rig.armR.add(cam);
        rig.root.position.set(sp.x, 0, sp.z);
        scene.add(rig.root);
        pl.journalists.push({
            x: sp.x, z: sp.z, rig,
            recordCd: 0,
            recordingTimer: 0,
            phase: Math.random() * 6
        });
    }
}

function spawnNewsVan(px, pz, pyaw) {
    const pl = state.paperLeak;
    if (!pl || pl.newsVan) return;
    const { scene, mats } = engine;
    const vx = clamp(px - Math.sin(pyaw) * 44, -WORLD_HALF + 20, WORLD_HALF - 20);
    const vz = clamp(pz - Math.cos(pyaw) * 44, -WORLD_HALF + 20, WORLD_HALF - 20);
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 4.6), new THREE.MeshLambertMaterial({ color: '#f8fafc' }));
    body.position.y = 1.25;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.42, 4.64), new THREE.MeshLambertMaterial({ color: '#dc2626' }));
    stripe.position.y = 1.2;
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.15, 0.4, 8), mats.chrome);
    dish.position.set(0, 2.35, -0.6);
    const tag = makeSignSprite('📺 LIVE NEWS VAN', '#dc2626', '#ffffff');
    tag.position.set(0, 3.2, 0);
    g.add(body, stripe, dish, tag);
    g.position.set(vx, 0, vz);
    scene.add(g);
    pl.newsVan = { grp: g, x: vx, z: vz, yaw: pyaw };
    showToast('📺 LIVE NEWS VAN is tailing you! Lose them with clean driving!', '#f87171');
}

function spawnRouteObstacles(route) {
    const pl = state.paperLeak;
    if (!pl || !route || route.length < 3) return;
    const { scene, mats } = engine;
    const kinds = ['procession', 'rally', 'carjam', 'barricade'];
    const segCount = route.length - 2;
    const desired = Math.min(4, segCount);
    const step = Math.max(1, Math.floor(segCount / desired));

    let kIdx = 0;
    for (let i = 1; i < route.length - 1 && pl.routeObstacles.length < 5; i += step) {
        const a = route[i], b = route[i + 1];
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;
        const roadYaw = Math.atan2(b.x - a.x, b.z - a.z);
        const rx = Math.cos(roadYaw), rz = -Math.sin(roadYaw);
        const fx = Math.sin(roadYaw), fz = Math.cos(roadYaw);
        const kind = kinds[kIdx % kinds.length];
        kIdx++;

        const grp = new THREE.Group();
        grp.position.set(mx, 0, mz);
        grp.rotation.y = roadYaw;
        let label = '';

        if (kind === 'procession') {
            // Festive decorated baraat cart + real dancing NPCs
            const cart = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 3.0), new THREE.MeshStandardMaterial({ color: '#be185d', roughness: 0.5 }));
            cart.position.set(-1.6, 0.7, 0); cart.castShadow = true;
            const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.8, 0.85, 6), new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 }));
            canopy.position.set(-1.6, 2.45, 0);
            [-0.8, 0.8].forEach((px) => {
                const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), mats.gold);
                pole.position.set(-1.6 + px, 1.65, 0);
                grp.add(pole);
            });
            grp.add(cart, canopy);
            for (let p = -3; p <= 4; p++) {
                const wx = mx + rx * ((p % 4) * 1.6 - 2.4) + fx * (p < 1 ? -1.4 : 1.4);
                const wz = mz + rz * ((p % 4) * 1.6 - 2.4) + fz * (p < 1 ? -1.4 : 1.4);
                const npc = spawnNpc('ped', wx, wz);
                npc.isPaperObstacleNpc = true;
                npc.isPaperRally = true;
                npc.yaw = roadYaw + Math.PI;
                pl.obstacleNpcs.push(npc);
            }
            label = '🎺 BARAAT PROCESSION!';
        } else if (kind === 'rally') {
            // Political rally podium + saffron/green banner + dense crowd of real protesters
            const aura = new THREE.Mesh(
                new THREE.RingGeometry(5.5, 6.4, 24),
                new THREE.MeshBasicMaterial({ color: '#ff7a18', side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
            );
            aura.rotation.x = -Math.PI / 2;
            aura.position.y = 0.12;
            const stage = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.75, 2.2), new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.7 }));
            stage.position.set(1.5, 0.38, 0); stage.castShadow = true;
            const podium = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.7), mats.wood);
            podium.position.set(1.5, 1.25, 0.5);
            const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6), mats.pole);
            flagPole.position.set(2.9, 1.8, -0.6);
            const flag = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.06), new THREE.MeshLambertMaterial({ color: '#ff7a18' }));
            flag.position.set(3.4, 2.85, -0.6);
            grp.add(aura, stage, podium, flagPole, flag);
            for (let r = 0; r < 10; r++) {
                const row = Math.floor(r / 5);
                const col = (r % 5) - 2;
                const wx = mx + rx * (col * 1.65) + fx * (row === 0 ? -1.8 : 1.8);
                const wz = mz + rz * (col * 1.65) + fz * (row === 0 ? -1.8 : 1.8);
                const npc = spawnNpc('ped', wx, wz);
                npc.isPaperObstacleNpc = true;
                npc.isPaperRally = true;
                npc.yaw = roadYaw + Math.PI;
                pl.obstacleNpcs.push(npc);
            }
            label = '🚩 POLITICAL RALLY!';
        } else if (kind === 'carjam') {
            // Real physical vehicles parked across the road so OBB collision works!
            const jamSpecs = [
                { kind: 'taxi', offR: -3.2, offF: -1.8, yawOff: 0.12 },
                { kind: 'auto', offR: 1.8, offF: 1.5, yawOff: -0.25 },
                { kind: 'car', offR: -1.2, offF: 4.5, yawOff: 0.08 }
            ];
            for (const js of jamSpecs) {
                const vx = mx + rx * js.offR + fx * js.offF;
                const vz = mz + rz * js.offR + fz * js.offF;
                const v = spawnVehicle(js.kind, vx, vz, roadYaw + js.yawOff, false);
                v.isPaperObstacle = true;
                pl.obstacleVehicles.push(v);
            }
            label = '🚗 TRAFFIC CAR JAM!';
        } else {
            // Real physical barricades from Props.js!
            [-2.4, 2.6].forEach((offR, bi) => {
                const bx = mx + rx * offR + fx * (bi * 1.8);
                const bz = mz + rz * offR + fz * (bi * 1.8);
                const bar = spawnBarricade(scene, bx, bz, roadYaw);
                pl.obstacleBarricades.push(bar);
            });
            label = '🚧 POLICE BARRICADE!';
        }

        const sp = makeSignSprite(label, '#0f172a', '#fde047');
        sp.scale.set(4.4, 1.15, 1);
        sp.position.set(0, 4.0, 0);
        grp.add(sp);
        scene.add(grp);
        pl.routeObstacles.push({ kind, grp, x: mx, z: mz, radius: 5.5, hit: false });
    }
}

export function startPaperLeakMission() {
    if (state.paperLeak && state.paperLeak.active) return;
    if (!state.paperSites) return;
    if (!canStartMission(true)) return;
    const ps = state.paperSites;
    ps.paperBundle.visible = false;

    const loc = selectRandomCollectorLocation(state.lastCollectorId);
    state.lastCollectorId = loc.id;
    const route = buildRoadGpsRoute(ps.pressX, ps.pressZ, loc);

    // Optional single complication (max 1 per attempt for fairness)
    const compPool = ['NONE', 'NONE', 'LATE_ARRIVAL', 'LOCATION_CHANGE', 'JOURNALIST_AT_MEET'];
    const complication = pick(compPool);

    state.stars = 0; state.heat = 0; state.bustedMeter = 0;
    state.paperLeak = {
        active: true,
        timer: 90.0,
        mediaAttention: 0,
        collectorLoc: loc,
        route,
        routeIdx: 0,
        rerouteCd: 0,
        collectorGrp: null,
        collectorRig: null,
        collectorBeacon: null,
        collectorReady: complication !== 'LATE_ARRIVAL',
        lateTimer: complication === 'LATE_ARRIVAL' ? 7.5 : 0,
        complication,
        compTriggered: false,
        callTimer: 11.0,
        callIdx: 0,
        phoneShowTimer: 0,
        incidentTimer: 4.0,
        incident: null,
        routeObstacles: [],
        obstacleVehicles: [],
        obstacleBarricades: [],
        obstacleNpcs: [],
        journalists: [],
        newsVan: null,
        incidentCooldowns: new Map(),
        lastReason: 'Secret deal exposed by public witnesses!',
        lastMedWarn: false,
        lastHighWarn: false,
        arrivedInCar: false
    };

    spawnCollectorAt(loc);
    spawnRouteObstacles(route);
    spawnPaperJournalists(complication === 'JOURNALIST_AT_MEET' ? loc : null);

    sfx.tenderWin();
    showToast(`📄 PAPERS STOLEN! Follow GPS to Collector at ${loc.name} in 1:30!`, '#e9d5ff');
    setNews('BREAKING: Confidential exam papers vanish from State Printing Press!');
}

export function showPaperPhoneCall(msg) {
    const pl = state.paperLeak;
    if (!pl) return;
    pl.phoneShowTimer = 5.5;
    if (ui.paperPhoneTxt) ui.paperPhoneTxt.textContent = msg;
    if (ui.paperPhoneCall) ui.paperPhoneCall.classList.add('visible');
    sfx.bribeSuccess();
}

export function reportMediaIncident(kind, x, z, baseAmount, reasonLabel) {
    const pl = state.paperLeak;
    if (!pl || !pl.active) return;

    const now = state.time;
    const prevCd = pl.incidentCooldowns.get(kind) || 0;
    if (now < prevCd) return;
    pl.incidentCooldowns.set(kind, now + 1.6);

    let witnesses = 0;
    let recordedPopups = 0;
    for (let i = 0; i < state.npcs.length; i++) {
        const n = state.npcs[i];
        if (n.role === 'cop' || n.state === 'DOWN') continue;
        const d = dist2D(x, z, n.x, n.z);
        if (d < 30) {
            witnesses++;
            if (recordedPopups < 2 && Math.random() < 0.5) {
                recordedPopups++;
                spawnComicPopup(n.x, 2.6, n.z, '📱 RECORDING!', '#facc15');
            }
            if (n.state === 'IDLE') {
                n.state = 'FLEE';
                n.panicLevel = Math.max(n.panicLevel || 0, 2);
                n.fleeAngle = Math.atan2(n.x - x, n.z - z) + rand(-0.6, 0.6);
                n.rerouteTimer = 1.8;
            }
        }
    }

    let journalistCaught = false;
    for (const j of pl.journalists) {
        if (dist2D(x, z, j.x, j.z) < 34 && j.recordCd <= 0) {
            j.recordCd = 5.0;
            j.recordingTimer = 2.2;
            journalistCaught = true;
            spawnComicPopup(j.x, 2.8, j.z, '📸 CAUGHT ON CAMERA!', '#ef4444');
            showToast('📸 Journalist filmed the incident!', '#ef4444');
        }
    }

    const isCollision = kind === 'MINOR_COLLISION' || kind === 'MAJOR_COLLISION';
    let mult = 1.0;
    if (witnesses === 0 && !journalistCaught) {
        mult = isCollision ? 0.2 : 0.55;
    } else if (witnesses <= 2) {
        mult = 0.85;
    } else {
        mult = 1.25;
    }

    let gain = Math.round(baseAmount * mult);
    if (journalistCaught) gain += MEDIA_INCIDENT_WEIGHTS.JOURNALIST_RECORD;
    if (gain <= 0) return;

    pl.mediaAttention = Math.min(100, pl.mediaAttention + gain);
    if (reasonLabel) pl.lastReason = reasonLabel;

    if (pl.mediaAttention >= 45 && !pl.newsVan && state.player) {
        const p = state.player;
        const px = p.vehicle ? p.vehicle.x : p.x;
        const pz = p.vehicle ? p.vehicle.z : p.z;
        const pyaw = p.vehicle ? p.vehicle.yaw : p.yaw;
        spawnNewsVan(px, pz, pyaw);
    }
}

export function spawnPaperIncident(px, pz, pyaw, timerLeft = 90) {
    const { scene } = engine;
    const pl = state.paperLeak;
    if (!pl || pl.incident) return;

    const aheadX = clamp(px + Math.sin(pyaw) * 38, -WORLD_HALF + 20, WORLD_HALF - 20);
    const aheadZ = clamp(pz + Math.cos(pyaw) * 38, -WORLD_HALF + 20, WORLD_HALF - 20);

    // Progressive obstacle pool based on remaining time
    let types;
    if (timerLeft > 70) {
        types = ['cow', 'auto', 'cart'];
    } else if (timerLeft > 50) {
        types = ['barricade', 'pothole', 'wedding', 'cart'];
    } else if (timerLeft > 30) {
        types = ['barricade', 'waterlog', 'vip', 'rally'];
    } else {
        types = ['barricade', 'rally', 'vip', 'cop'];
    }
    const kind = pick(types);

    const grp = new THREE.Group();
    grp.position.set(aheadX, 0, aheadZ);
    grp.rotation.y = pyaw;
    let label = '';

    if (kind === 'barricade') {
        const barMat = new THREE.MeshLambertMaterial({ color: '#dc2626' });
        const stripeMat = new THREE.MeshLambertMaterial({ color: '#f8fafc' });
        for (let i = -1; i <= 1; i += 2) {
            const barrier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.35), barMat);
            barrier.position.set(i * 1.6, 0.55, 0);
            const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 0.38), stripeMat);
            stripe.position.set(i * 1.6, 0.72, 0);
            grp.add(barrier, stripe);
        }
        label = '🚧 ROAD REPAIR BARRICADE!';
    } else if (kind === 'pothole' || kind === 'waterlog') {
        const pad = new THREE.Mesh(
            new THREE.CircleGeometry(3.2, 14),
            new THREE.MeshBasicMaterial({ color: kind === 'waterlog' ? '#0284c7' : '#334155', transparent: true, opacity: 0.75 })
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.y = 0.08;
        grp.add(pad);
        label = kind === 'waterlog' ? '🌊 WATERLOGGED ROAD!' : '🕳️ DEEP POTHOLE ZONE!';
    } else if (kind === 'cart') {
        const cart = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.0, 1.3), new THREE.MeshLambertMaterial({ color: '#78350f' }));
        cart.position.y = 0.65;
        grp.add(cart);
        label = '🛒 HANDCART CROSSING!';
    } else if (kind === 'cow') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 2.0), new THREE.MeshLambertMaterial({ color: '#f8fafc' }));
        body.position.y = 0.85;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.7), new THREE.MeshLambertMaterial({ color: '#cbd5e1' }));
        head.position.set(0, 1.15, 1.15);
        grp.add(body, head);
        label = '🐄 HOLY COW ON ROAD!';
    } else if (kind === 'wedding') {
        for (let i = -1; i <= 1; i++) {
            const dancer = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 1.6, 6), new THREE.MeshLambertMaterial({ color: pick(['#ec4899', '#eab308', '#ef4444']) }));
            dancer.position.set(i * 2.2, 0.8, 0);
            grp.add(dancer);
        }
        label = '🎺 BARAAT PROCESSION!';
    } else if (kind === 'rally') {
        for (let i = -1; i <= 1; i++) {
            const flag = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.2), new THREE.MeshLambertMaterial({ color: '#ff7a18' }));
            flag.position.set(i * 2.4, 1.0, 0);
            grp.add(flag);
        }
        label = '🚩 RALLY ROADBLOCK!';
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

    pl.incident = { kind, grp, x: aheadX, z: aheadZ, life: 18.0, hit: false };
    showToast(label, '#fde047');
}

export function finishPaperLeakMission(outcome, msg, cashReward) {
    const { scene } = engine;
    const pl = state.paperLeak;
    if (!pl) return;
    if (pl.incident && pl.incident.grp) scene.remove(pl.incident.grp);
    if (pl.routeObstacles) {
        for (const obs of pl.routeObstacles) scene.remove(obs.grp);
    }
    if (pl.obstacleVehicles) {
        for (const v of pl.obstacleVehicles) {
            if (state.player && state.player.vehicle === v) continue;
            scene.remove(v.root);
            const idx = state.vehicles.indexOf(v);
            if (idx !== -1) state.vehicles.splice(idx, 1);
        }
    }
    if (pl.obstacleBarricades) {
        for (const b of pl.obstacleBarricades) {
            scene.remove(b.mesh);
            const idx = state.barricades.indexOf(b);
            if (idx !== -1) state.barricades.splice(idx, 1);
        }
    }
    if (pl.obstacleNpcs) {
        for (const n of pl.obstacleNpcs) {
            scene.remove(n.rig.root);
            const idx = state.npcs.indexOf(n);
            if (idx !== -1) state.npcs.splice(idx, 1);
        }
    }
    if (pl.collectorGrp) scene.remove(pl.collectorGrp);
    if (pl.journalists) {
        for (const j of pl.journalists) scene.remove(j.rig.root);
    }
    if (pl.newsVan && pl.newsVan.grp) scene.remove(pl.newsVan.grp);
    state.paperLeak = null;

    if (state.paperSites) {
        state.paperSites.paperBundle.visible = true;
    }
    if (ui.paperHud) ui.paperHud.classList.remove('visible');
    if (ui.paperPhoneCall) ui.paperPhoneCall.classList.remove('visible');

    const isSuccess = outcome === 'PERFECT' || outcome === 'MESSY';
    if (isSuccess) {
        state.cash += cashReward;
        state.stats.cashCollected += cashReward;
        state.influence = clamp(state.influence + (outcome === 'PERFECT' ? 20 : 12), 0, 100);
        sfx.tenderWin();
    } else {
        sfx.wasted();
    }

    setNews(msg);
    if (ui.kabzaResultModal) {
        ui.kabzaResultTitle.textContent = outcome === 'PERFECT'
            ? '🏆 SECRET HANDOVER COMPLETE!'
            : (outcome === 'MESSY' ? '📰 MESSY HANDOVER!' : (outcome === 'LATE' ? '⏰ DEAL MISSED — TIME UP!' : (outcome === 'CRASHED' ? '💥 VEHICLE CRASHED — MISSION FAILED!' : '📺 EXAM PAPER LEAK EXPOSED — CAUGHT ON CAMERA!')));
        ui.kabzaResultTitle.style.color = isSuccess ? '#4ade80' : '#ef4444';
        ui.kabzaResultDesc.textContent = isSuccess
            ? `${msg} Reward: +₹${cashReward.toLocaleString()}!`
            : msg;
        state.lastFailedMission = isSuccess ? null : 'PAPER_LEAK';
        if (ui.kabzaRetryBtn) ui.kabzaRetryBtn.style.display = 'none';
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
            if (!isAllowedPaperVehicle(p)) {
                showToast('🚗 Paper Leak requires a Car or Truck! (No walking, cycle, or motorbike)', '#f87171');
                return true;
            }
            startPaperLeakMission();
            return true;
        }
        return false;
    }

    const pl = state.paperLeak;
    const loc = pl.collectorLoc;
    if (dist2D(px, pz, loc.x, loc.z) < 9.0) {
        if (p.vehicle || p.aircraft) {
            if (!isAllowedPaperVehicle(p)) {
                showToast('🚗 Use a Car or Truck for Paper Leak, then park & exit [F]!', '#f87171');
                return true;
            }
            showToast('🚗 Park & Exit [F] to hand over papers on foot!', '#facc15');
            return true;
        }
        if (!pl.arrivedInCar) {
            showToast('🚗 Bring a Car or Truck to the Collector first!', '#f87171');
            return true;
        }
        if (!pl.collectorReady) {
            showToast(`⏳ Collector arriving in ${Math.ceil(pl.lateTimer)}s!`, '#facc15');
            return true;
        }
        if (pl.collectorRig && pl.collectorRig.armR) {
            pl.collectorRig.armR.rotation.x = -1.2;
        }
        sfx.cash();
        showPaperPhoneCall('Collector: "Finally, you made it. Papers laaye ho? Yeh lo tumhara paisa!"');
        if (pl.mediaAttention >= 50) {
            finishPaperLeakMission('MESSY', 'Papers handed over, but media heat cut your payout!', 5000);
        } else {
            finishPaperLeakMission('PERFECT', 'Collector: "Jaldi do, koi dekhne se pehle. Yeh lo tumhara paisa!"', 5000);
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
                if (isAllowedPaperVehicle(p)) {
                    ui.paperPromptPill.textContent = '🖨️ Steal Exam Papers! [E] or Tap to Start PAPER LEAK';
                    ui.paperPromptPill.classList.remove('insufficient');
                } else {
                    ui.paperPromptPill.textContent = '🚗 Need a Car or Truck to Start PAPER LEAK!';
                    ui.paperPromptPill.classList.add('insufficient');
                }
                ui.paperPromptPill.classList.add('visible');
            } else {
                ui.paperPromptPill.classList.remove('visible', 'insufficient');
            }
        }
        return;
    }

    const pl = state.paperLeak;
    pl.timer = Math.max(0, pl.timer - dt);
    if (pl.collectorBeacon) pl.collectorBeacon.rotation.y += dt * 1.4;
    if (pl.collectorRig && pl.collectorRig.root) {
        pl.collectorRig.root.rotation.y = Math.atan2(px - pl.collectorLoc.x, pz - pl.collectorLoc.z);
    }

    if (pl.phoneShowTimer > 0) {
        pl.phoneShowTimer -= dt;
        if (pl.phoneShowTimer <= 0 && ui.paperPhoneCall) ui.paperPhoneCall.classList.remove('visible');
    }

    const loc = pl.collectorLoc;
    const distMeet = dist2D(px, pz, loc.x, loc.z);

    // Late arrival complication
    if (!pl.collectorReady && distMeet < 24) {
        pl.lateTimer = Math.max(0, pl.lateTimer - dt);
        if (pl.lateTimer <= 0) {
            pl.collectorReady = true;
            showToast('🕵️ Paper Collector has arrived! Hand over [E]!', '#4ade80');
        }
    }

    // Location change complication (~48s remaining)
    if (pl.complication === 'LOCATION_CHANGE' && !pl.compTriggered && pl.timer < 52 && distMeet > 35) {
        pl.compTriggered = true;
        const newLoc = selectRandomCollectorLocation(loc.id, px, pz, 180);
        pl.collectorLoc = newLoc;
        pl.route = buildRoadGpsRoute(px, pz, newLoc);
        pl.routeIdx = 0;
        if (pl.routeObstacles) {
            for (const obs of pl.routeObstacles) scene.remove(obs.grp);
            pl.routeObstacles.length = 0;
        }
        spawnRouteObstacles(pl.route);
        spawnCollectorAt(newLoc);
        showPaperPhoneCall(`Collector: "Spot compromised! Meet me at ${newLoc.name}!"`);
        showToast(`📍 GPS UPDATED: Collector moved to ${newLoc.name}!`, '#facc15');
    }

    const pyaw = p.vehicle ? p.vehicle.yaw : p.yaw;

    // Advance GPS route & increase Media Attention if player goes off the map path
    if (pl.rerouteCd > 0) pl.rerouteCd = Math.max(0, pl.rerouteCd - dt);
    if (pl.offRouteWarnCd > 0) pl.offRouteWarnCd = Math.max(0, pl.offRouteWarnCd - dt);
    if (pl.route && pl.route.length > 0) {
        while (pl.routeIdx < pl.route.length - 1 && dist2D(px, pz, pl.route[pl.routeIdx].x, pl.route[pl.routeIdx].z) < 22) {
            pl.routeIdx++;
        }
        let minRouteDist = Infinity;
        for (let ri = 0; ri < pl.route.length - 1; ri++) {
            const a = pl.route[ri], b = pl.route[ri + 1];
            const abx = b.x - a.x, abz = b.z - a.z;
            const lenSq = abx * abx + abz * abz || 1;
            const t = clamp(((px - a.x) * abx + (pz - a.z) * abz) / lenSq, 0, 1);
            const d = dist2D(px, pz, a.x + abx * t, a.z + abz * t);
            if (d < minRouteDist) minRouteDist = d;
        }
        if (pl.timer < 86 && minRouteDist > 22) {
            pl.mediaAttention = Math.min(100, pl.mediaAttention + dt * 5.5);
            pl.lastReason = 'Drove off the GPS route and attracted media attention!';
            if (pl.offRouteWarnCd <= 0) {
                pl.offRouteWarnCd = 3.2;
                showToast('⚠️ Off GPS Route! Follow the purple map path!', '#facc15');
            }
        }
        if (pl.rerouteCd <= 0 && minRouteDist > 115) {
            pl.rerouteCd = 3.0;
            pl.route = buildRoadGpsRoute(px, pz, pl.collectorLoc);
            pl.routeIdx = 0;
        }
    }

    // Journalists & news van
    for (const j of pl.journalists) {
        if (j.recordCd > 0) j.recordCd = Math.max(0, j.recordCd - dt);
        if (j.recordingTimer > 0) j.recordingTimer = Math.max(0, j.recordingTimer - dt);
        if (dist2D(px, pz, j.x, j.z) < 42) {
            j.rig.root.rotation.y = Math.atan2(px - j.x, pz - j.z);
            j.rig.armR.rotation.x = j.recordingTimer > 0 ? -1.45 : -0.35 + Math.sin(state.time * 2 + j.phase) * 0.1;
        }
    }
    if (pl.newsVan) {
        const nv = pl.newsVan;
        const dVan = dist2D(nv.x, nv.z, px, pz);
        if (dVan > 16) {
            const ang = Math.atan2(px - nv.x, pz - nv.z);
            nv.yaw = ang;
            const vanSpd = dVan > 40 ? 25 : 19;
            nv.x += Math.sin(ang) * vanSpd * dt;
            nv.z += Math.cos(ang) * vanSpd * dt;
            nv.grp.position.set(nv.x, 0, nv.z);
            nv.grp.rotation.y = ang;
        }
        if (dVan < 28) {
            pl.mediaAttention = Math.min(100, pl.mediaAttention + dt * 2.4);
        }
    }

    pl.callTimer -= dt;
    if (pl.callTimer <= 0) {
        pl.callTimer = 24.0;
        const calls = [
            'Collector: "Jaldi aao, time kam hai!"',
            'Printing Press Guard: "Missing papers reported!"',
            'Rival Gang: "Hand over the papers or we ram you!"'
        ];
        showPaperPhoneCall(calls[pl.callIdx % calls.length]);
        pl.callIdx++;
    }

    // Check fixed road obstacles placed along the route
    if (pl.routeObstacles) {
        for (const obs of pl.routeObstacles) {
            if (!obs.hit && dist2D(px, pz, obs.x, obs.z) < obs.radius) {
                obs.hit = true;
                const spd = p.vehicle ? Math.hypot(p.vehicle.vx, p.vehicle.vz) : Math.hypot(p.vx, p.vz);
                if (p.vehicle) {
                    p.vehicle.vx *= 0.55;
                    p.vehicle.vz *= 0.55;
                    state.shake = Math.max(state.shake, 0.35);
                }
                if (spd > 6) {
                    sfx.crash(false);
                    reportMediaIncident('MINOR_COLLISION', obs.x, obs.z, MEDIA_INCIDENT_WEIGHTS.MINOR_COLLISION, `Crashed through ${obs.kind} on the road!`);
                    showToast(`💥 Crashed into ${obs.kind.toUpperCase()}! Slow down!`, '#f87171');
                }
            }
        }
    }

    if (pl.incident) {
        const inc = pl.incident;
        inc.life -= dt;
        const dInc = dist2D(px, pz, inc.x, inc.z);
        if (!inc.hit && dInc < 4.5) {
            inc.hit = true;
            const spd = p.vehicle ? Math.hypot(p.vehicle.vx, p.vehicle.vz) : Math.hypot(p.vx, p.vz);
            if (p.vehicle && inc.kind !== 'cop') {
                p.vehicle.vx *= 0.62;
                p.vehicle.vz *= 0.62;
                state.shake = Math.max(state.shake, 0.3);
            }
            if (inc.kind === 'cop' && spd > 16) {
                reportMediaIncident('MINOR_COLLISION', inc.x, inc.z, 10, 'Speeding past Traffic Cop caught on camera!');
                showToast('👮 Speeding past Traffic Cop raised Media Attention!', '#fb923c');
            } else if (spd > 6) {
                reportMediaIncident('MINOR_COLLISION', inc.x, inc.z, MEDIA_INCIDENT_WEIGHTS.MINOR_COLLISION, 'Hit road obstacle in public!');
                sfx.crash(false);
                showToast('💥 Road Obstacle Hit!', '#f87171');
            }
        }
        if (inc.life <= 0 || dInc > 68) {
            scene.remove(inc.grp);
            pl.incident = null;
        }
    } else if (distMeet > 30) {
        pl.incidentTimer -= dt;
        if (pl.incidentTimer <= 0) {
            const baseInt = pl.timer > 60 ? rand(9, 13) : rand(6.5, 10.5);
            pl.incidentTimer = distMeet < 75 ? baseInt * 1.4 : baseInt;
            spawnPaperIncident(px, pz, pyaw, pl.timer);
        }
    }

    if (pl.mediaAttention >= 25 && !pl.lastMedWarn) {
        pl.lastMedWarn = true;
        showToast('📱 Bystanders are recording! Drive carefully!', '#facc15');
    }
    if (pl.mediaAttention >= 50 && !pl.lastHighWarn) {
        pl.lastHighWarn = true;
        setNews('MEDIA ALERT: Suspicious vehicle spotted near Printing Press!');
    }

    if (distMeet < 16.0 && isAllowedPaperVehicle(p)) {
        pl.arrivedInCar = true;
    }

    if (ui.paperPromptPill) {
        if (distMeet < ((p.vehicle || p.aircraft) ? 13.0 : 9.0)) {
            if (p.vehicle || p.aircraft) {
                ui.paperPromptPill.textContent = isAllowedPaperVehicle(p)
                    ? '🚗 Park & Exit [F] to Hand Over Papers!'
                    : '🚫 Need a Car or Truck (Not Cycle/Bike/Air)!';
                ui.paperPromptPill.classList.toggle('insufficient', !isAllowedPaperVehicle(p));
            } else {
                ui.paperPromptPill.textContent = pl.arrivedInCar
                    ? '🤝 [E] HAND OVER PAPERS'
                    : '🚗 Bring a Car or Truck Here First!';
                ui.paperPromptPill.classList.toggle('insufficient', !pl.arrivedInCar);
            }
            ui.paperPromptPill.classList.add('visible');
        } else if ((p.vehicle && !isAllowedPaperVehicle(p)) || p.aircraft) {
            ui.paperPromptPill.textContent = '🚫 Paper Leak requires a Car or Truck!';
            ui.paperPromptPill.classList.add('visible', 'insufficient');
        } else {
            ui.paperPromptPill.classList.remove('visible', 'insufficient');
        }
    }

    if (ui.paperHud) {
        ui.paperHud.classList.add('visible');
        const mins = Math.floor(pl.timer / 60);
        const secs = Math.floor(pl.timer % 60);
        ui.paperTimerLbl.textContent = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
        ui.paperDestLbl.textContent = `Collector: ${loc.name}`;
        ui.paperDistLbl.textContent = `${Math.round(distMeet)}m`;
        ui.paperMediaFill.style.width = `${pl.mediaAttention}%`;
        const lvl = pl.mediaAttention >= 80 ? 'CRITICAL' : (pl.mediaAttention >= 50 ? 'HIGH' : (pl.mediaAttention >= 25 ? 'MEDIUM' : 'LOW'));
        ui.paperMediaLvl.textContent = lvl;
        ui.paperMediaLvl.style.color = pl.mediaAttention >= 80 ? '#ef4444' : (pl.mediaAttention >= 50 ? '#fb923c' : (pl.mediaAttention >= 25 ? '#facc15' : '#4ade80'));
    }

    // Fail mission if player's getaway vehicle rolls over/wrecks or falls into deep water
    if (p.vehicle && (p.vehicle.rolledOver || p.vehicle.hp <= 15)) {
        finishPaperLeakMission('CRASHED', 'Your vehicle crashed and rolled over! Exam papers scattered on the road!', 0);
        return;
    }
    if (!p.aircraft && (p.vehicle ? p.vehicle.y : p.y) <= RIVER_WATER_Y - 0.55 && (px > 294 || px < -294)) {
        finishPaperLeakMission('CRASHED', 'Your vehicle fell into deep water! Confidential papers ruined!', 0);
        return;
    }

    if (pl.timer <= 0) {
        finishPaperLeakMission('LATE', 'Time up! The Paper Collector left the meeting spot!', 0);
    } else if (pl.mediaAttention >= 100) {
        finishPaperLeakMission('EXPOSED', `Failure Reason: ${pl.lastReason || 'Caught on camera by news media!'}`, 0);
    }
}
