import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { WORLD_WEST, WORLD_EAST, WORLD_HALF, AIRCRAFT_SPECS } from '../config/constants.js';
import { clamp, lerp, dist2D } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { showToast, spawnComicPopup } from '../ui/Notifications.js';
import { spawnBurst } from '../systems/Pools.js';
import { resetHumanRigPose } from './HumanRig.js';
import { triggerRecovery } from '../police/WantedSystem.js';
import { pushAircraftOutOfBuildings, sampleFlyoverSurface } from '../systems/Collision.js';
import { triggerSkyscraperCollapse, triggerWestTowerBlast } from '../world/WestIsland.js';
import { engine, keys, joy, state } from '../core/State.js';

export function spawnAircraft(kind, x, z, yaw, liveryCol = '#f8fafc') {
    const { mats, scene } = engine;
    const spec = AIRCRAFT_SPECS[kind];
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const hullMat = new THREE.MeshStandardMaterial({ color: liveryCol, roughness: 0.25, metalness: 0.25 });
    const accentCol = kind === 'cargo' ? '#475569' : (kind === 'heli' ? '#0284c7' : (kind === 'jet' ? '#1d4ed8' : '#f97316'));
    const accentMat = new THREE.MeshStandardMaterial({ color: accentCol, roughness: 0.35, metalness: 0.2 });
    const chromeMat = mats.chrome;
    let rotor = null, tailRotor = null;

    if (spec.isHeli) {
        const cabin = new THREE.Mesh(new THREE.SphereGeometry(1.35, 14, 10), hullMat);
        cabin.scale.set(0.95, 0.88, 1.95);
        cabin.position.set(0, 1.45, 0.3); cabin.castShadow = true;

        const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.glass);
        canopy.scale.set(0.9, 0.9, 1.45);
        canopy.rotation.x = Math.PI * 0.32;
        canopy.position.set(0, 1.52, 1.15);

        const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.62, 2.2, 10), accentMat);
        cowl.rotation.x = Math.PI / 2; cowl.position.set(0, 2.38, -0.2);

        const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.36, 4.8, 8), hullMat);
        boom.rotation.x = Math.PI / 2; boom.position.set(0, 1.72, -3.8);
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 0.95), accentMat);
        fin.rotation.x = -0.25; fin.position.set(0, 2.25, -6.1);
        const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.45), accentMat);
        hStab.position.set(0, 1.72, -5.3);

        [-0.95, 0.95].forEach((sx) => {
            const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 6), mats.pole);
            skid.rotation.x = Math.PI / 2; skid.position.set(sx, 0.08, 0.3);
            [-0.8, 1.1].forEach((sz) => {
                const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.9, 5), mats.pole);
                strut.position.set(sx * 0.85, 0.45, sz);
                strut.rotation.z = sx > 0 ? 0.25 : -0.25;
                body.add(strut);
            });
            body.add(skid);
        });

        rotor = new THREE.Group();
        rotor.position.set(0, 2.75, 0.1);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.3, 8), chromeMat);
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.05, 0.28), mats.pole);
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 9.2), mats.pole);
        rotor.add(hub, b1, b2);

        tailRotor = new THREE.Group();
        tailRotor.position.set(0.24, 2.25, -6.25);
        const tr1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.65, 0.16), mats.pole);
        const tr2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.65), mats.pole);
        tailRotor.add(tr1, tr2);

        const navTail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), mats.redGlow);
        navTail.position.set(0, 2.95, -6.3);
        body.add(cabin, canopy, cowl, boom, fin, hStab, rotor, tailRotor, navTail);
    } else {
        const sc = kind === 'airliner' ? 1.55 : (kind === 'cargo' ? 1.35 : (kind === 'jet' ? 1.12 : 0.9));
        const fuseLen = 10.2 * sc, fuseR = 0.88 * sc;

        const fuse = new THREE.Mesh(new THREE.CylinderGeometry(fuseR, fuseR * 0.92, fuseLen * 0.72, 16), hullMat);
        fuse.rotation.x = Math.PI / 2; fuse.position.y = 1.55 * sc; fuse.castShadow = true;

        const nose = new THREE.Mesh(new THREE.SphereGeometry(fuseR, 14, 10), hullMat);
        nose.scale.set(1, 0.92, 2.1);
        nose.position.set(0, 1.52 * sc, fuseLen * 0.36);

        const tailCone = new THREE.Mesh(new THREE.ConeGeometry(fuseR * 0.92, fuseLen * 0.34, 14), hullMat);
        tailCone.rotation.x = -Math.PI / 2;
        tailCone.position.set(0, 1.62 * sc, -fuseLen * 0.52);

        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(fuseR * 1.01, fuseR * 0.94, fuseLen * 0.72, 16, 1, true), accentMat);
        stripe.rotation.x = Math.PI / 2;
        stripe.scale.set(1.01, 1.01, 0.25);
        stripe.position.set(0, 1.55 * sc, 0);

        const glass = new THREE.Mesh(new THREE.SphereGeometry(fuseR * 0.85, 12, 8), mats.glass);
        glass.scale.set(0.95, 0.55, 1.45);
        glass.position.set(0, 1.92 * sc, fuseLen * 0.34);

        const wingHalf = (kind === 'airliner' ? 8.8 : (kind === 'cargo' ? 7.8 : (kind === 'jet' ? 6.4 : 5.6))) * sc;
        const wingY = (kind === 'cargo' ? 2.18 : 1.28) * sc;
        const sweep = kind === 'prop' ? 0.08 : 0.32;
        [-1, 1].forEach((side) => {
            const wing = new THREE.Mesh(new THREE.BoxGeometry(wingHalf, 0.16 * sc, 2.15 * sc), hullMat);
            wing.position.set(side * (wingHalf / 2 + fuseR * 0.5), wingY, 0.2 * sc - (wingHalf * 0.22 * sweep));
            wing.rotation.y = side * sweep;
            wing.rotation.z = side * 0.04;
            wing.castShadow = true;

            const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.14 * sc, 0.95 * sc, 0.85 * sc), accentMat);
            winglet.position.set(side * (wingHalf + fuseR * 0.45), wingY + 0.55 * sc, 0.2 * sc - (wingHalf * 0.45 * sweep));
            winglet.rotation.z = -side * 0.22;

            const nav = new THREE.Mesh(new THREE.SphereGeometry(0.13 * sc, 6, 6), side < 0 ? mats.redGlow : mats.greenGlow);
            nav.position.set(side * (wingHalf + fuseR * 0.45), wingY + 0.15 * sc, 0.35 * sc - (wingHalf * 0.45 * sweep));
            body.add(wing, winglet, nav);
        });

        const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.22 * sc, 2.7 * sc, 1.9 * sc), accentMat);
        tailV.rotation.x = -0.35;
        tailV.position.set(0, 2.85 * sc, -fuseLen * 0.48);
        [-1, 1].forEach((side) => {
            const tailH = new THREE.Mesh(new THREE.BoxGeometry(2.3 * sc, 0.12 * sc, 1.05 * sc), hullMat);
            tailH.position.set(side * 1.15 * sc, 1.85 * sc, -fuseLen * 0.5);
            tailH.rotation.y = side * 0.25;
            body.add(tailH);
        });

        [[-1.35 * sc, -0.3 * sc], [1.35 * sc, -0.3 * sc], [0, fuseLen * 0.32]].forEach(([wx, wz]) => {
            const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * sc, 0.06 * sc, 1.0 * sc, 6), chromeMat);
            strut.position.set(wx, 0.72 * sc, wz);
            const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * sc, 0.32 * sc, 0.24 * sc, 10), mats.tire);
            wh.rotation.z = Math.PI / 2; wh.position.set(wx, 0.32 * sc, wz);
            body.add(strut, wh);
        });

        body.add(fuse, nose, tailCone, glass);

        if (kind === 'prop') {
            const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.28 * sc, 0.65 * sc, 10), accentMat);
            spinner.rotation.x = Math.PI / 2;
            spinner.position.set(0, 1.52 * sc, fuseLen * 0.36 + 1.85 * sc);
            rotor = new THREE.Group();
            rotor.position.set(0, 1.52 * sc, fuseLen * 0.36 + 1.65 * sc);
            for (let b = 0; b < 3; b++) {
                const bl = new THREE.Mesh(new THREE.BoxGeometry(0.18 * sc, 1.45 * sc, 0.06 * sc), mats.pole);
                bl.rotation.z = (b / 3) * Math.PI * 2;
                bl.position.set(Math.sin(bl.rotation.z) * 0.65 * sc, Math.cos(bl.rotation.z) * 0.65 * sc, 0);
                rotor.add(bl);
            }
            body.add(spinner, rotor);
        } else {
            const engX = kind === 'jet' ? 1.35 * sc : 2.9 * sc;
            const engY = kind === 'jet' ? 1.85 * sc : (kind === 'cargo' ? 1.95 * sc : 0.92 * sc);
            const engZ = kind === 'jet' ? -fuseLen * 0.28 : 0.65 * sc;
            [-engX, engX].forEach((ex) => {
                const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.44 * sc, 0.38 * sc, 1.9 * sc, 12), hullMat);
                pod.rotation.x = Math.PI / 2; pod.position.set(ex, engY, engZ);
                const intake = new THREE.Mesh(new THREE.TorusGeometry(0.41 * sc, 0.07 * sc, 8, 14), chromeMat);
                intake.position.set(ex, engY, engZ + 0.95 * sc);
                const core = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * sc, 0.32 * sc, 0.2, 10), mats.pole);
                core.rotation.x = Math.PI / 2; core.position.set(ex, engY, engZ + 0.88 * sc);
                body.add(pod, intake, core);
            });
        }
    }

    const sy = sampleFlyoverSurface(x, z, 5).h;
    root.position.set(x, sy, z);
    root.rotation.y = yaw;
    scene.add(root);

    const a = {
        id: Math.random().toString(36).slice(2),
        kind, spec, root, body, rotor, tailRotor,
        x, y: sy, z, vx: 0, vy: 0, vz: 0,
        yaw, pitch: 0, roll: 0, speed: 0,
        engineOn: false, driver: null, rotorSpd: 0, hangarBonusCd: 0, landingMode: false,
        crashing: false, crashTimer: 0, crashDuration: 2.6, _fireFxCd: 0
    };
    state.aircraft.push(a);
    return a;
}

export function toggleAircraftLanding() {
    const p = state.player;
    if (!p || !p.aircraft) return;
    const a = p.aircraft;
    const groundY = sampleFlyoverSurface(a.x, a.z, a.y).h;
    if (a.y <= groundY + 0.15 && Math.abs(a.speed) < 1.5) {
        a.landingMode = false;
        a.engineOn = false;
        a.vx = 0; a.vy = 0; a.vz = 0; a.speed = 0;
        showToast(`${a.spec.icon} ${a.spec.name} Parked`, '#4ade80');
        return;
    }
    a.landingMode = !a.landingMode;
    showToast(
        a.landingMode ? `🛬 Auto-Landing ${a.spec.name}...` : `✈️ Manual Flight Control`,
        a.landingMode ? '#38bdf8' : '#fde047'
    );
}

function startAircraftCrash(a, stuckInSkyscraper = false) {
    if (!a || a.crashing || a.dead) return;
    a.crashing = true;
    a.crashTimer = 0;
    a.stuckInSkyscraper = stuckInSkyscraper;
    a.crashDuration = stuckInSkyscraper ? 1.6 : 2.6;
    a._fireFxCd = 0;
    a.engineOn = false;
    a.landingMode = false;

    if (stuckInSkyscraper && state.westSkyscraper && state.westSkyscraper.group) {
        const sk = state.westSkyscraper;
        const dx = sk.x - a.x;
        const dz = sk.z - a.z;
        const d = Math.hypot(dx, dz) || 1;
        a.x += (dx / d) * 1.8;
        a.z += (dz / d) * 1.8;
        a.vx = 0; a.vy = 0; a.vz = 0; a.speed = 0;
        a.pitch = -0.22;
        a._stuckOffX = a.x - sk.group.position.x;
        a._stuckOffY = a.y - sk.group.position.y;
        a._stuckOffZ = a.z - sk.group.position.z;
    } else {
        a.vx *= 0.35;
        a.vz *= 0.35;
        a.vy = Math.min(a.vy, -1.5);
    }

    sfx.crash(true);
    sfx.explosion();
    state.shake = Math.max(state.shake, 0.72);
    spawnBurst(a.x, a.y + 1.2, a.z, '#f97316', 14, 12, 0.55);
    spawnBurst(a.x, a.y + 1.0, a.z, '#ef4444', 10, 10, 0.5);
    spawnBurst(a.x, a.y + 1.4, a.z, '#334155', 10, 8, 0.7);
    spawnComicPopup(a.x, a.y + 3.0, a.z, stuckInSkyscraper ? '💥 IMPACT! STUCK!' : '🔥 MAYDAY! CRASHING!', '#f97316');
    showToast(stuckInSkyscraper ? `💥 ${a.spec.name} crashed into the skyscraper!` : `🔥 ${a.spec.name} caught fire! Crashing...`, '#f97316');
}

function explodeAircraft(a) {
    if (!a || a.dead) return;
    const { scene } = engine;
    const p = state.player;
    const sp = a.spec;
    a.dead = true;
    a.crashing = false;
    a.engineOn = false;
    a.landingMode = false;
    a.driver = null;
    a.vx = 0; a.vy = 0; a.vz = 0; a.speed = 0;

    sfx.explosion();
    state.shake = Math.max(state.shake, 0.85);
    spawnBurst(a.x, a.y + 1.2, a.z, '#fef08a', 14, 16, 0.55);
    spawnBurst(a.x, a.y + 1.4, a.z, '#f97316', 22, 16, 0.85);
    spawnBurst(a.x, a.y + 1.0, a.z, '#ef4444', 18, 14, 0.75);
    spawnBurst(a.x, a.y + 1.1, a.z, '#334155', 16, 10, 0.95);
    spawnComicPopup(a.x, a.y + 3.2, a.z, '💥 KA-BOOM!', '#ef4444');

    a.root.visible = false;
    scene.remove(a.root);
    const idx = state.aircraft.indexOf(a);
    if (idx !== -1) state.aircraft.splice(idx, 1);

    if (p && p.aircraft === a) {
        if (!a._hitSkyscraper) {
            if (p.rig && p.rig.root) {
                if (p.rig.root.parent !== scene) scene.add(p.rig.root);
                p.rig.root.visible = true;
                resetHumanRigPose(p.rig);
            }
            p.aircraft = null;
        }
        p.hp = 0;
        p.invuln = 6.5;
        showToast(`💥 ${sp.name} crashed in flames!`, '#ef4444');
        const delayMs = a._hitSkyscraper ? 5600 : 1800;
        setTimeout(() => {
            if (state.mode === 'PLAYING') triggerRecovery('WASTED');
        }, delayMs);
    }
}

export function updatePlayerFlying(dt, a) {
    if (!a || a.dead) return;
    const p = state.player;
    const sp = a.spec;
    if (a.hangarBonusCd > 0) a.hangarBonusCd = Math.max(0, a.hangarBonusCd - dt);

    if (a.crashing) {
        a.crashTimer += dt;
        const groundY = sampleFlyoverSurface(a.x, a.z, a.y).h;
        if (a.stuckInSkyscraper && state.westSkyscraper && state.westSkyscraper.group) {
            const gp = state.westSkyscraper.group.position;
            a.x = gp.x + a._stuckOffX;
            a.y = gp.y + a._stuckOffY;
            a.z = gp.z + a._stuckOffZ;
            a.vx = 0; a.vy = 0; a.vz = 0; a.speed = 0;
        } else {
            a.vy = lerp(a.vy, -6.5, dt * 1.8);
            a.vx *= Math.pow(0.32, dt);
            a.vz *= Math.pow(0.32, dt);
            a.speed = Math.hypot(a.vx, a.vz);
            a.yaw += (sp.isHeli ? 1.9 : 0.85) * dt;
            a.pitch = lerp(a.pitch, -0.38, dt * 1.8);
            a.roll = lerp(a.roll, 0.62, dt * 2.0);
            a.x = clamp(a.x + a.vx * dt, WORLD_WEST - 120, WORLD_EAST + 120);
            a.z = clamp(a.z + a.vz * dt, -WORLD_HALF - 120, WORLD_HALF + 120);
            a.y = Math.max(groundY, a.y + a.vy * dt);
            pushAircraftOutOfBuildings(a, sp.radius * 0.78);
        }

        a._fireFxCd -= dt;
        if (a._fireFxCd <= 0) {
            a._fireFxCd = 0.06;
            spawnBurst(a.x, a.y + 0.9, a.z, '#f97316', 4, 6, 0.45);
            spawnBurst(a.x, a.y + 1.0, a.z, '#ef4444', 3, 5, 0.4);
            spawnBurst(a.x, a.y + 1.2, a.z, '#fef08a', 2, 4, 0.25);
            spawnBurst(a.x, a.y + 1.4, a.z, '#334155', 3, 5, 0.75);
        }

        p.x = a.x; p.y = a.y; p.z = a.z; p.yaw = a.yaw;
        if (a.crashTimer >= a.crashDuration || (!a.stuckInSkyscraper && a.y <= groundY + 0.15 && a.crashTimer >= 1.15)) {
            explodeAircraft(a);
        }
        return;
    }

    if (keys['KeyE'] && !a._eLock) {
        a._eLock = true;
        a.engineOn = !a.engineOn;
        if (!a.engineOn) a.landingMode = false;
        showToast(a.engineOn ? `✈️ ${sp.name} Engine Started!` : `✈️ ${sp.name} Engine Stopped`, '#38bdf8');
    }
    if (!keys['KeyE']) a._eLock = false;

    if (keys['KeyL'] && !a._lLock) {
        a._lLock = true;
        toggleAircraftLanding();
    }
    if (!keys['KeyL']) a._lLock = false;

    const joyFwd = joy.active ? clamp(-joy.dy, -1, 1) : 0;
    const joyTurn = joy.active ? clamp(-joy.dx, -1, 1) : 0;
    const keyFwd = ((keys['KeyW'] || keys['ArrowUp']) ? 1 : 0) - ((keys['KeyS'] || keys['ArrowDown']) ? 1 : 0);
    const keyTurn = ((keys['KeyA'] || keys['ArrowLeft']) ? 1 : 0) - ((keys['KeyD'] || keys['ArrowRight']) ? 1 : 0);
    const fwdIn = clamp(keyFwd + joyFwd, -1, 1);
    const steer = clamp(keyTurn + joyTurn, -1, 1);
    const climb = keys['Space'];
    const desc = keys['ShiftLeft'] || keys['ShiftRight'] || keys['KeyC'];

    if (climb || fwdIn > 0.25) a.engineOn = true;
    if (a.landingMode && (climb || fwdIn > 0.55)) {
        a.landingMode = false;
    }

    const groundY = sampleFlyoverSurface(a.x, a.z, a.y).h;
    const alt = Math.max(0, a.y - groundY);
    const airborne = alt > 0.35;

    if (sp.isHeli) {
        if (a.landingMode) {
            a.yaw += steer * sp.turn * 0.5 * dt;
            a.vx = lerp(a.vx, 0, dt * 3.5);
            a.vz = lerp(a.vz, 0, dt * 3.5);
            a.speed = Math.hypot(a.vx, a.vz);
            const sinkRate = alt > 3.5 ? -8.5 : -2.6;
            a.vy = lerp(a.vy, sinkRate, dt * 5.0);
            a.pitch = lerp(a.pitch, 0, dt * 6.0);
            a.roll = lerp(a.roll, 0, dt * 6.0);
        } else {
            a.yaw += steer * sp.turn * dt;
            const strafeIn = (keys['KeyQ'] ? 1 : 0) - (keys['KeyX'] ? 1 : 0);

            if (a.engineOn) {
                let targetVy = 0;
                if (climb) targetVy = 21.0;
                else if (desc) targetVy = alt < 3.2 ? -4.5 : -15.0;
                a.vy = lerp(a.vy, targetVy, dt * 5.2);
            } else {
                a.vy = airborne ? Math.max(-14, a.vy - 16 * dt) : 0;
            }

            const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
            const rx = fz, rz = -fx;
            const moveSpd = airborne ? sp.maxSpeed : 0;
            const tVx = (fx * fwdIn + rx * strafeIn) * moveSpd;
            const tVz = (fz * fwdIn + rz * strafeIn) * moveSpd;
            a.vx = lerp(a.vx, tVx, dt * 3.4);
            a.vz = lerp(a.vz, tVz, dt * 3.4);
            a.speed = Math.hypot(a.vx, a.vz);
            a.pitch = lerp(a.pitch, airborne ? fwdIn * 0.24 : 0, dt * 5.5);
            a.roll = lerp(a.roll, airborne ? (steer * 0.24 - strafeIn * 0.25) : 0, dt * 5.5);
        }
    } else {
        if (a.landingMode) {
            a.yaw += steer * sp.turn * 0.55 * dt;
            const targetSpd = airborne ? 15.0 : 0;
            a.speed = lerp(a.speed, targetSpd, dt * (airborne ? 1.8 : 3.2));
            const targetPitch = alt > 4.0 ? -0.16 : 0.04;
            a.pitch = lerp(a.pitch, airborne ? targetPitch : 0, dt * 5.0);
            a.roll = lerp(a.roll, airborne ? steer * 0.22 : 0, dt * 5.5);
            const cosP = Math.cos(a.pitch);
            a.vx = Math.sin(a.yaw) * a.speed * cosP;
            a.vz = Math.cos(a.yaw) * a.speed * cosP;
            a.vy = airborne ? lerp(a.vy, alt > 4.0 ? -6.8 : -2.4, dt * 4.5) : 0;
        } else {
            if (a.engineOn) {
                if (fwdIn > 0.05) {
                    a.speed = Math.min(sp.maxSpeed, a.speed + sp.accel * fwdIn * dt);
                } else if (fwdIn < -0.05) {
                    const minSpd = airborne ? 13 : -6;
                    a.speed = Math.max(minSpd, a.speed + sp.accel * 1.25 * fwdIn * dt);
                } else {
                    a.speed = lerp(a.speed, airborne ? Math.max(20, a.speed * 0.994) : 0, dt * 0.75);
                }
            } else {
                a.speed = lerp(a.speed, 0, dt * 1.1);
            }

            const turnFactor = airborne ? 1.0 : clamp(Math.abs(a.speed) / 10, 0.25, 1.0);
            a.yaw += steer * sp.turn * turnFactor * dt;

            let targetPitch = 0;
            if (climb && a.speed >= sp.takeoffSpeed) targetPitch = 0.48;
            else if (fwdIn > 0.5 && a.speed >= sp.takeoffSpeed + 4 && !desc) targetPitch = 0.14;
            else if (desc && airborne) targetPitch = alt < 3.5 ? -0.08 : -0.32;
            a.pitch = lerp(a.pitch, targetPitch, dt * 4.8);
            a.roll = lerp(a.roll, airborne ? steer * 0.48 : 0, dt * 5.2);

            const cosP = Math.cos(a.pitch);
            a.vx = Math.sin(a.yaw) * a.speed * cosP;
            a.vz = Math.cos(a.yaw) * a.speed * cosP;
            if (airborne || ((climb || fwdIn > 0.5) && a.speed >= sp.takeoffSpeed && targetPitch > 0)) {
                a.vy = Math.sin(a.pitch) * a.speed - (a.speed < sp.takeoffSpeed ? 8.5 : 0);
            } else {
                a.vy = 0;
            }
        }
    }

    a.x = clamp(a.x + a.vx * dt, WORLD_WEST - 120, WORLD_EAST + 120);
    a.z = clamp(a.z + a.vz * dt, -WORLD_HALF - 120, WORLD_HALF + 120);
    const maxAlt = 95;
    if (a.y > 85 && a.vy > 0) {
        a.vy *= Math.max(0, 1 - (a.y - 85) / 10);
    }
    a.y = clamp(a.y + a.vy * dt, groundY, maxAlt);

    if (a.y <= groundY + 0.08) {
        a.y = groundY;
        a.vy = Math.max(0, a.vy);
        a.pitch = lerp(a.pitch, 0, dt * 8);
        a.roll = lerp(a.roll, 0, dt * 8);

        if (a.landingMode) {
            if (sp.isHeli || Math.abs(a.speed) < 1.8) {
                a.vx = 0; a.vz = 0; a.speed = 0;
                a.landingMode = false;
                a.engineOn = false;
                showToast(`${sp.icon} ${sp.name} Landed!`, '#4ade80');
            } else {
                a.speed = lerp(a.speed, 0, dt * 3.8);
            }
        } else if (!sp.isHeli && desc && a.speed > 0) {
            a.speed = lerp(a.speed, 0, dt * 2.5);
        }

        const inHangar = a.z >= -210 && a.z <= -190 && (Math.abs(a.x - 582) < 9 || Math.abs(a.x - 778) < 9 || Math.abs(a.x - 816) < 9);
        if (inHangar && Math.abs(a.speed) < 3.5 && a.hangarBonusCd <= 0) {
            a.hangarBonusCd = 20;
            state.cash += 500;
            showToast('🛠️ Hangar Parked! +₹500 Maintenance Bonus', '#4ade80');
        }
    }

    a._hitSkyscraper = false;
    const impactSpd = pushAircraftOutOfBuildings(a, sp.radius * 0.78);
    if (a._hitSkyscraper && impactSpd >= 4.0) {
        triggerSkyscraperCollapse(a.x, a.z);
        startAircraftCrash(a, true);
        return;
    }
    const wt = state.westTower;
    if (wt && a.y < wt.topY && dist2D(a.x, a.z, wt.x, wt.z) < 5.8 + sp.radius * 0.78) {
        triggerWestTowerBlast(a.x, a.y, a.z);
        startAircraftCrash(a);
        return;
    }
    if (impactSpd >= (sp.isHeli ? 20 : 24)) {
        startAircraftCrash(a);
        return;
    }

    if (airborne && a.y > 38 && state.stars > 0) {
        state.heat = Math.max(0, state.heat - dt * 16);
        if (state.heat <= 1) { state.stars = 0; showToast('✈️ Escaped Police Radar at High Altitude!', '#4ade80'); }
    }

    p.x = a.x; p.y = a.y; p.z = a.z; p.yaw = a.yaw;
}

export function updateAllAircraft(dt) {
    const { scene } = engine;
    if (state.atcRadar) state.atcRadar.rotation.y += dt * 1.4;
    for (const a of state.aircraft) {
        const targetSpin = a.engineOn ? (a.spec.isHeli ? 22 : 28) : 0;
        a.rotorSpd = lerp(a.rotorSpd, targetSpin, dt * 3.0);
        if (a.rotor) {
            if (a.spec.isHeli) a.rotor.rotation.y += a.rotorSpd * dt;
            else a.rotor.rotation.z += a.rotorSpd * dt;
        }
        if (a.tailRotor) a.tailRotor.rotation.x += a.rotorSpd * 1.4 * dt;

        a.root.position.set(a.x, a.y, a.z);
        a.root.rotation.order = 'YXZ';
        a.root.rotation.y = a.yaw;
        a.root.rotation.x = -a.pitch;
        a.root.rotation.z = -a.roll;
    }

    const p = state.player;
    if (!p) return;
    const px = p.aircraft ? p.aircraft.x : (p.vehicle ? p.vehicle.x : p.x);
    const py = p.aircraft ? p.aircraft.y : (p.vehicle ? p.vehicle.y : p.y);
    const pz = p.aircraft ? p.aircraft.z : (p.vehicle ? p.vehicle.z : p.z);

    if (!state.airportMission && !p.aircraft && !p.vehicle && dist2D(px, pz, 646, -184) < 9.5) {
        if (keys['KeyE'] && !state._apMissionLock) {
            state._apMissionLock = true;
            const cps = [
                { x: 760, y: 26, z: -268 },
                { x: 224, y: 42, z: 0 },
                { x: 0, y: 48, z: 224 },
                { x: -740, y: 38, z: 120 },
                { x: 690, y: 22, z: -268 }
            ];
            const ring = new THREE.Mesh(
                new THREE.TorusGeometry(8.5, 0.7, 10, 24),
                new THREE.MeshBasicMaterial({ color: '#facc15' })
            );
            ring.position.set(cps[0].x, cps[0].y, cps[0].z);
            scene.add(ring);
            state.airportMission = { idx: 0, cps, ring };
            showToast('✈️ AIR RACE STARTED! Grab any plane/heli & fly through 5 sky rings!', '#facc15');
        }
    }
    if (!keys['KeyE']) state._apMissionLock = false;

    if (state.airportMission) {
        const am = state.airportMission;
        const cur = am.cps[am.idx];
        am.ring.rotation.y += dt * 1.5;
        if (Math.hypot(px - cur.x, py - cur.y, pz - cur.z) < 13.5) {
            sfx.tenderWin();
            am.idx++;
            if (am.idx >= am.cps.length) {
                scene.remove(am.ring);
                state.airportMission = null;
                state.cash += 4000;
                state.influence = clamp(state.influence + 15, 0, 100);
                showToast('🏆 AIR RACE COMPLETE! +₹4,000 & +15 Influence!', '#4ade80');
            } else {
                const nxt = am.cps[am.idx];
                am.ring.position.set(nxt.x, nxt.y, nxt.z);
                showToast(`✈️ Checkpoint ${am.idx}/${am.cps.length} cleared!`, '#38bdf8');
            }
        }
    }
}

