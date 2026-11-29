import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { ROADS, BRIDGE_Z, WEST_BRIDGE_Z } from '../config/constants.js';
import { dist2D, rand, pick } from '../utils/Math.js';
import { makeSignSprite } from '../utils/Textures.js';
import { spawnVehicle } from '../entities/VehicleManager.js';
import { spawnAircraft } from '../entities/Aircraft.js';
import { spawnNpc } from '../npc/NPCManager.js';
import { spawnOfficeDecorations } from '../missions/BribeOffices.js';
import { engine, state } from '../core/State.js';

function spawnAzadiProtestRally(cx, cz) {
    const { scene, mats } = engine;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const aura = new THREE.Mesh(
        new THREE.RingGeometry(6.8, 7.8, 26),
        new THREE.MeshBasicMaterial({ color: '#ff7a18', side: THREE.DoubleSide, transparent: true, opacity: 0.5 })
    );
    aura.rotation.x = -Math.PI / 2; aura.position.y = 0.12;
    const sign = makeSignSprite('✊ AZADI PROTEST RALLY', '#ea580c', '#fef08a');
    sign.position.set(0, 4.2, 0);
    g.add(aura, sign);
    scene.add(g);

    for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const rad = rand(2.2, 6.2);
        const nx = cx + Math.cos(ang) * rad;
        const nz = cz + Math.sin(ang) * rad;
        const n = spawnNpc('ped', nx, nz);
        n.isAzadiProtester = true;
        n.homeX = nx;
        n.homeZ = nz;
        n.yaw = ang + Math.PI;
        n.sloganCd = rand(0.5, 4.2);

        if (i % 2 === 0 && n.rig && n.rig.armL) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 5), mats.wood);
            pole.position.set(0, -0.3, 0.25);
            const placard = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.06), new THREE.MeshLambertMaterial({ color: i % 4 === 0 ? '#ff7a18' : '#16a34a' }));
            placard.position.set(0, 0.45, 0.25);
            n.rig.armL.add(pole, placard);
        }
    }
}

function spawnElectionRally(cx, cz, candidate = 'CHAIWALA', color = '#15803d') {
    const { scene, mats } = engine;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const aura = new THREE.Mesh(
        new THREE.RingGeometry(6.8, 7.8, 26),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.5 })
    );
    aura.rotation.x = -Math.PI / 2; aura.position.y = 0.12;
    const podium = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.85, 1.8), new THREE.MeshStandardMaterial({ color, roughness: 0.65 }));
    podium.position.set(0, 0.42, 0); podium.castShadow = true;
    const sign = makeSignSprite(`🗳️ VOTE FOR ${candidate}!`, color, '#fef08a');
    sign.position.set(0, 4.2, 0);
    g.add(aura, podium, sign);
    scene.add(g);

    for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const rad = rand(2.5, 6.4);
        const nx = cx + Math.cos(ang) * rad;
        const nz = cz + Math.sin(ang) * rad;
        const n = spawnNpc('ped', nx, nz);
        n.isElectionSupporter = true;
        n.electionCandidate = candidate;
        n.homeX = nx;
        n.homeZ = nz;
        n.yaw = ang + Math.PI;
        n.sloganCd = rand(0.5, 4.2);

        if (i % 2 === 0 && n.rig && n.rig.armL) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 5), mats.wood);
            pole.position.set(0, -0.3, 0.25);
            const flag = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.06), new THREE.MeshLambertMaterial({ color: i % 4 === 0 ? color : '#facc15' }));
            flag.position.set(0, 0.45, 0.25);
            n.rig.armL.add(pole, flag);
        }
    }
}

export function spawnInitialTrafficAndCrowd() {
    spawnVehicle('suv', 6, 18, Math.PI, false, '#ffffff');
    spawnVehicle('bike', -6, 16, Math.PI * 0.9, false, '#dc2626');
    spawnVehicle('scooter', 11, 14, Math.PI * 0.85, false, '#38bdf8');
    spawnVehicle('taxi', -12, 22, Math.PI * 0.5, false);
    spawnVehicle('sport', 16, 26, Math.PI, false, '#ef4444');
    spawnVehicle('ambassador', -16, 12, 0, false);
    spawnVehicle('bus', 22, 36, Math.PI, false);
    spawnVehicle('cycle', -5, 25, Math.PI * 0.5, false, '#111827');
    spawnVehicle('truck', 10, 34, Math.PI, false, '#ea580c');
    spawnVehicle('auto', -10, 34, 0, false);
    spawnVehicle('jcb', -24, -102, 0.5, false);
    spawnVehicle('jcb', 104, -22, -0.5, false);
    spawnVehicle('police', 106, -104, 0, false);

    const starterTipper = spawnVehicle('tipper', 274, 14, Math.PI, false, '#eab308');
    starterTipper.sandLoad = 0;
    const ghatTipper1 = spawnVehicle('tipper', 302, -142, Math.PI / 2, false, '#ea580c');
    ghatTipper1.sandLoad = 20;
    const rivalTipper1 = spawnVehicle('tipper', 280, -70, 0, true, '#dc2626');
    rivalTipper1.sandLoad = 85;
    const rivalTipper2 = spawnVehicle('tipper', 280, 95, Math.PI, true, '#0284c7');
    rivalTipper2.sandLoad = 95;
    spawnOfficeDecorations();

    const trafficKinds = ['car', 'taxi', 'ambassador', 'sport', 'auto', 'scooter', 'bike', 'cycle', 'truck', 'bus', 'suv'];
    for (let i = 0; i < 24; i++) {
        const kind = trafficKinds[i % trafficKinds.length];
        const horiz = Math.random() > 0.5;
        const road = pick(ROADS);
        const dir = Math.random() > 0.5 ? 1 : -1;
        const lane = dir * 4.0;
        const along = rand(-165, 165);
        const x = horiz ? along : road - lane;
        const z = horiz ? road + lane : along;
        const yaw = horiz ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
        if (dist2D(x, z, 0, 20) < 22) continue;
        spawnVehicle(kind, x, z, yaw, true);
    }

    for (let i = 0; i < 26; i++) {
        const road = pick(ROADS);
        const horiz = Math.random() > 0.5;
        const side = Math.random() > 0.5 ? 1 : -1;
        const along = rand(-165, 165);
        const px = horiz ? along : road + side * 10.6;
        const pz = horiz ? road + side * 10.6 : along;
        spawnNpc('ped', px, pz);
    }

    for (let i = 0; i < 8; i++) {
        const rx = pick([-56, 56, -112, 112]) + rand(-14, 14);
        const rz = pick([-56, 56, -112, 112]) + rand(-14, 14);
        spawnNpc('goon', rx, rz);
    }

    for (let i = 0; i < 6; i++) {
        const rx = pick(ROADS) + (Math.random() > 0.5 ? 10 : -10);
        const rz = pick(ROADS) + (Math.random() > 0.5 ? 10 : -10);
        if (dist2D(rx, rz, 0, 20) > 35) spawnNpc('cop', rx, rz);
    }

    // Interactive Azadi Protest Rallies & Election Rallies (real NPCs: punch, kick, shoot, or ram with full physics)
    spawnAzadiProtestRally(0, 102);
    spawnAzadiProtestRally(-66, 46);
    spawnElectionRally(66, -46, 'CHAIWALA', '#15803d');
    spawnElectionRally(112, 102, 'CHAIWALA', '#15803d');
    spawnElectionRally(-66, -46, 'PAPPU', '#2563eb');
    spawnElectionRally(-112, 102, 'PAPPU', '#2563eb');

    const bridgeCar = spawnVehicle('car', 345, BRIDGE_Z + 2.4, Math.PI / 2, true, '#38bdf8');
    bridgeCar.isIslandTraffic = true;
    const bridgeAuto = spawnVehicle('auto', 430, BRIDGE_Z - 2.4, -Math.PI / 2, true);
    bridgeAuto.isIslandTraffic = true;
    const islBike = spawnVehicle('bike', 620 + 2.2, -90, 0, true, '#f97316');
    islBike.isIslandTraffic = true;
    const islCar = spawnVehicle('car', 750 - 2.2, 20, Math.PI, true, '#10b981');
    islCar.isIslandTraffic = true;

    spawnVehicle('jcb', 755, 22, 0.4, false);
    spawnVehicle('suv', 824, -46, -0.5, false, '#111827');
    spawnVehicle('bike', 540, 38, 1.2, false, '#dc2626');
    spawnVehicle('auto', 606, -50, Math.PI / 2, false);

    [
        [614, -48], [626, -64], [542, 46], [662, -102], [758, 66], [516, -12]
    ].forEach(([nx, nz]) => spawnNpc('ped', nx, nz));
    [
        [824, -52], [834, -40], [820, -44], [840, -50]
    ].forEach(([gx, gz]) => spawnNpc('goon', gx, gz));

    const wBridgeCar = spawnVehicle('car', -350, WEST_BRIDGE_Z + 2.2, -Math.PI / 2, true, '#ef4444');
    wBridgeCar.isWestIslandTraffic = true;
    const wBridgeTruck = spawnVehicle('truck', -430, WEST_BRIDGE_Z - 2.2, Math.PI / 2, true, '#f97316');
    wBridgeTruck.isWestIslandTraffic = true;
    const wIslBike = spawnVehicle('bike', -620 + 2.0, -40, 0, true, '#eab308');
    wIslBike.isWestIslandTraffic = true;
    spawnVehicle('suv', -725, 114, 0.8, false, '#1e293b');
    spawnVehicle('jcb', -550, -8, -0.4, false);
    spawnVehicle('auto', -568, 108, 1.1, false);

    [
        [-562, 106], [-538, -8], [-616, 48], [-730, 112]
    ].forEach(([nx, nz]) => spawnNpc('ped', nx, nz));
    [
        [-786, 26], [-790, 36], [-802, 34]
    ].forEach(([gx, gz]) => spawnNpc('goon', gx, gz));

    state.aircraft = [];
    spawnAircraft('prop', 582, -203, Math.PI, '#f8fafc');
    spawnAircraft('jet', 675, -218, -Math.PI / 2, '#f8fafc');
    spawnAircraft('airliner', 714, -218, Math.PI, '#f8fafc');
    spawnAircraft('cargo', 832, -222, -Math.PI / 2, '#cbd5e1');
    spawnAircraft('prop', 548, -236, 0, '#fde047');
    spawnAircraft('heli', 644, -214, 0, '#f8fafc');
    spawnAircraft('heli', 732, -214, Math.PI / 2, '#dc2626');
    spawnAircraft('heli', 844, -242, -Math.PI / 2, '#0f172a');
    spawnAircraft('heli', 705, 48, 0, '#0284c7');

    spawnVehicle('suv', 662, -168, Math.PI / 2, false, '#0284c7');
    spawnVehicle('truck', 604, -206, Math.PI, false, '#dc2626');
    spawnVehicle('truck', 748, -212, Math.PI, false, '#f8fafc');
    [
        [686, -178], [696, -184], [648, -188], [628, -204], [608, -204], [744, -206]
    ].forEach(([ax, az]) => spawnNpc('ped', ax, az));
}

