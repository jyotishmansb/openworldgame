import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { WORLD_WEST, WORLD_EAST, WORLD_HALF, VEH_SPECS } from '../config/constants.js';
import { clamp, pick } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { showToast, setNews, spawnComicPopup } from '../ui/Notifications.js';
import { getRiverTerrainHeight } from '../systems/Terrain.js';
import { pointInsideBuilding, sampleFlyoverSurface } from '../systems/Collision.js';
import { createVehicleVisual } from './VehicleModels.js';
import { createHumanRig, resetHumanRigPose } from './HumanRig.js';
import { spawnNpc } from '../npc/NPCManager.js';
import { addHeat } from '../police/WantedSystem.js';
import { engine, state } from '../core/State.js';

export function spawnVehicle(kind, x, z, yaw, hasNpcDriver = false, customColor = null) {
    const { scene } = engine;
    const spec = VEH_SPECS[kind];
    const visual = createVehicleVisual(kind, customColor);
    const spawnY = getRiverTerrainHeight(x, z);
    visual.root.position.set(x, spawnY, z);
    visual.root.rotation.y = yaw;
    scene.add(visual.root);

    const v = {
        id: Math.random().toString(36).slice(2),
        kind, spec, ...visual,
        x, y: spawnY, z, vx: 0, vy: 0, vz: 0, yaw,
        hp: spec.maxHp, maxHp: spec.maxHp,
        grounded: true, airtime: 0,
        driver: hasNpcDriver ? 'NPC' : null,
        isPolicePatrol: kind === 'police' && hasNpcDriver,
        friendlyTimer: 0,
        stunTimer: 0,
        scaredTimer: 0,
        boostTimer: 0,
        sandLoad: 0,
        sandSpilled: false,
        bedTiltTimer: 0,
        bedTilt: 0,
        unloadingDropoff: null,
        dumpyardUnload: null,
        isSandRival: false,
        mafiasEliminated: 0,
        shootCd: 0,
        dismounted: false,
        dead: false,
        angVel: 0,
        rollAngle: 0,
        rollVel: 0,
        rolledOver: false,
        rollResetTimer: 0,
        vibTimer: 0,
        vibAmp: 0,
        hitCooldowns: new Map(),
        badge: null,
        riderVisual: null,
        missionTag: null
    };

    if (hasNpcDriver && spec.openRider) {
        const rider = createHumanRig({
            shirt: pick(['#3b82f6', '#eab308', '#ec4899', '#10b981', '#cbd5e1']),
            pants: '#1e293b',
            hat: kind === 'bike' ? '#111827' : null,
            scale: 0.88
        });
        rider.root.position.set(0, spec.seatY - 0.65, spec.seatZ);
        rider.legL.rotation.x = -0.9;
        rider.legR.rotation.x = -0.9;
        rider.armL.rotation.x = -0.85;
        rider.armR.rotation.x = -0.85;
        visual.body.add(rider.root);
        v.riderVisual = rider.root;
    }

    state.vehicles.push(v);
    return v;
}

export function deployParachute(p) {
    const { mats } = engine;
    if (!p.parachuteMesh) {
        const chute = new THREE.Group();
        const canopy = new THREE.Mesh(
            new THREE.SphereGeometry(1.35, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
            new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.6, side: THREE.DoubleSide })
        );
        canopy.scale.set(1.15, 0.72, 0.92);
        canopy.position.y = 2.45;
        const band = new THREE.Mesh(
            new THREE.SphereGeometry(1.37, 12, 6, 0, Math.PI * 2, Math.PI * 0.18, Math.PI * 0.16),
            new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.6, side: THREE.DoubleSide })
        );
        band.scale.set(1.15, 0.72, 0.92);
        band.position.y = 2.45;
        [[-0.95, -0.45], [0.95, -0.45], [-0.95, 0.45], [0.95, 0.45]].forEach(([cx, cz]) => {
            const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.55, 4), mats.pole);
            cord.position.set(cx * 0.5, 1.85, cz * 0.5);
            cord.rotation.z = -cx * 0.28;
            cord.rotation.x = cz * 0.28;
            chute.add(cord);
        });
        chute.add(canopy, band);
        p.rig.root.add(chute);
        p.parachuteMesh = chute;
    }
    p.parachute = true;
    p.parachuteMesh.visible = true;
}

export function handleEnterExitVehicle() {
    if (state.mode !== 'PLAYING') return;
    const { scene } = engine;
    const p = state.player;

    if (p.aircraft) {
        const a = p.aircraft;
        a.driver = null;
        a.engineOn = false;
        a.landingMode = false;
        if (p.rig.root.parent !== scene) scene.add(p.rig.root);
        p.rig.root.visible = true;
        resetHumanRigPose(p.rig);
        const sideDist = a.spec.radius + 1.5;
        p.x = clamp(a.x + Math.cos(a.yaw) * sideDist, WORLD_WEST + 6, WORLD_EAST - 6);
        p.z = clamp(a.z - Math.sin(a.yaw) * sideDist, -WORLD_HALF + 6, WORLD_HALF - 6);
        const groundY = sampleFlyoverSurface(p.x, p.z, a.y).h;
        if (a.y > groundY + 4.0) {
            p.y = a.y;
            p.vx = a.vx * 0.45; p.vz = a.vz * 0.45; p.vy = -1.5;
            deployParachute(p);
            showToast('🪂 Parachute Deployed! W/A/S/D to glide!', '#facc15');
        } else {
            p.y = groundY;
            p.vx = 0; p.vz = 0; p.vy = 0;
            showToast(`Exited ${a.spec.name}`, '#e2e8f0');
        }
        p.aircraft = null;
        sfx.doorHijack();
        return;
    }

    if (p.vehicle) {
        const v = p.vehicle;
        v.driver = null;
        if (p.rig.root.parent !== scene) scene.add(p.rig.root);
        p.rig.root.visible = true;
        resetHumanRigPose(p.rig);
        p.strike = null;
        p.attackAnim = 0;
        p.locoBlend = 0;

        const sideDist = v.spec.radius + 1.25;
        let ex = v.x + Math.cos(v.yaw) * sideDist;
        let ez = v.z - Math.sin(v.yaw) * sideDist;
        if (pointInsideBuilding(ex, ez, 0.8)) {
            ex = v.x - Math.cos(v.yaw) * sideDist;
            ez = v.z + Math.sin(v.yaw) * sideDist;
        }
        p.x = clamp(ex, WORLD_WEST + 6, WORLD_EAST - 6);
        p.y = v.y;
        p.z = clamp(ez, -WORLD_HALF + 6, WORLD_HALF - 6);
        p.vx = v.vx * 0.25; p.vz = v.vz * 0.25;
        p.yaw = v.yaw;
        p.vehicle = null;

        sfx.doorHijack();
        sfx.setEngine(false, 0, 'cycle');
        showToast(`Hopped out of ${v.spec.name}`, '#e2e8f0');
        return;
    }

    if (state.nearAircraft) {
        const a = state.nearAircraft;
        a.driver = 'PLAYER';
        p.aircraft = a;
        p.rig.root.visible = false;
        p.x = a.x; p.y = a.y; p.z = a.z;
        sfx.doorHijack();
        showToast(`✈️ Boarded ${a.spec.name}! [W/Space] Fly • [F] Exit`, '#38bdf8');
        return;
    }

    const target = state.nearVeh;
    if (!target) {
        showToast('Walk closer to a car, bike, cycle, truck, or JCB!', '#fde047');
        return;
    }

    if (target.driver === 'NPC' || target.driver === 'POLICE') {
        const wasPolice = target.driver === 'POLICE' || target.kind === 'police';
        if (target.riderVisual) {
            target.body.remove(target.riderVisual);
            target.riderVisual = null;
        }
        const ejectX = target.x - Math.cos(target.yaw) * (target.spec.radius + 1.5);
        const ejectZ = target.z + Math.sin(target.yaw) * (target.spec.radius + 1.5);
        const ejected = spawnNpc(wasPolice ? 'cop' : 'ped', ejectX, ejectZ);
        ejected.vx = -Math.cos(target.yaw) * 8;
        ejected.vz = Math.sin(target.yaw) * 8;
        ejected.state = (wasPolice || Math.random() < 0.45) ? 'FIGHT' : 'FLEE';
        ejected.downTimer = 0.65;

        spawnComicPopup(ejectX, 2.5, ejectZ, wasPolice ? 'HEY! MY JEEP!' : 'OYE! MY RIDE!', '#f87171');
        addHeat(wasPolice ? 28 : 14);
        setNews(`GRAND THEFT FIXER: Bold political contractor yanks driver out of ${target.spec.name}!`);
    }

    target.driver = 'PLAYER';
    target.isPolicePatrol = false;
    target.friendlyTimer = 0;
    target.stunTimer = 0;
    p.vehicle = target;
    state.stats.vehiclesStolen++;

    if (target.spec.openRider) {
        resetHumanRigPose(p.rig);
        target.body.add(p.rig.root);
        p.rig.root.position.set(0, target.spec.seatY - 0.65, target.spec.seatZ);
        p.rig.root.rotation.set(0, 0, 0);
        p.rig.root.visible = true;
        p.rig.lathiMesh.visible = false;
        p.rig.legL.rotation.x = -0.95;
        p.rig.legR.rotation.x = -0.95;
        if (p.rig.kneeL) p.rig.kneeL.rotation.x = 1.05;
        if (p.rig.kneeR) p.rig.kneeR.rotation.x = 1.05;
        p.rig.armL.rotation.x = -0.75;
        p.rig.armR.rotation.x = -0.75;
        if (p.rig.elbowL) p.rig.elbowL.rotation.x = -0.45;
        if (p.rig.elbowR) p.rig.elbowR.rotation.x = -0.45;
    } else {
        p.rig.root.visible = false;
    }

    sfx.doorHijack();
    showToast(`${target.spec.icon} Stolen ${target.spec.name}!`, '#facc15');
}

