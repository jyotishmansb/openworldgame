import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { dist2D } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, spawnComicPopup } from '../ui/Notifications.js';
import { makeBillboardTexture } from '../utils/Textures.js';
import { spawnBurst } from '../systems/Pools.js';
import { createHumanRig } from '../entities/HumanRig.js';
import { registerDestructibleShop } from './DestructibleShops.js';
import { engine, state } from '../core/State.js';

export const CHAI_COST = 50;
export const CHAI_HEAL = 25;

let _chaiAssets = null;
function getChaiAssets() {
    if (_chaiAssets) return _chaiAssets;
    const signTex = makeBillboardTexture('CHAI • SAMOSA', 'HOT TAPRI • ₹50', '#9a3412', '#fef08a');
    _chaiAssets = {
        counterMat: new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.78 }),
        topMat: new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.55 }),
        canopyMat: new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.6 }),
        canopyTrimMat: new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.5 }),
        kettleMat: new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.6, roughness: 0.3 }),
        burnerGlowMat: new THREE.MeshBasicMaterial({ color: '#fb923c' }),
        samosaMat: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.65 }),
        kulhadMat: new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.85 }),
        signMat: new THREE.MeshLambertMaterial({ map: signTex }),
        ringMat: new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    };
    return _chaiAssets;
}

export function buildChaiStall(parent, x, z, rotY = 0) {
    const { mats } = engine;
    const ca = getChaiAssets();
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    // Wooden counter & top
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.92, 0.9), ca.counterMat);
    counter.position.set(0, 0.46, 0); counter.castShadow = true; counter.receiveShadow = true;
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.1, 1.04), ca.topMat);
    counterTop.position.set(0, 0.97, 0); counterTop.castShadow = true;
    const frontSign = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 0.06), ca.signMat);
    frontSign.position.set(0, 0.5, 0.47);

    // Canopy & support poles
    const poles = [];
    [-1.02, 1.02].forEach((px) => {
        const frontPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.35, 6), mats.pole);
        frontPole.position.set(px, 1.18, 0.42);
        const backPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.55, 6), mats.pole);
        backPole.position.set(px, 1.28, -0.95);
        poles.push(frontPole, backPole);
        g.add(frontPole, backPole);
    });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.12, 1.85), ca.canopyMat);
    canopy.position.set(0, 2.42, -0.2);
    canopy.rotation.x = 0.14; canopy.castShadow = true;
    const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.12, 0.18), ca.canopyTrimMat);
    canopyTrim.position.set(0, 2.29, 0.7);

    // Stove, glowing flame & steaming kettle
    const stove = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.12, 10), mats.pole);
    stove.position.set(-0.62, 1.08, 0.05);
    const burner = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.16, 10), ca.burnerGlowMat);
    burner.rotation.x = -Math.PI / 2; burner.position.set(-0.62, 1.15, 0.05);
    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.28, 10), ca.kettleMat);
    kettle.position.set(-0.62, 1.3, 0.05);
    const kettleLid = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.06, 8), ca.kettleMat);
    kettleLid.position.set(-0.62, 1.47, 0.05);

    // Kulhad cups stack
    for (let k = 0; k < 3; k++) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.045, 0.11, 8), ca.kulhadMat);
        cup.position.set(-0.15 + k * 0.14, 1.08, 0.18);
        g.add(cup);
    }

    // Glass samosa display case with golden samosas inside
    const samosaCase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.42, 0.48), mats.winGlass);
    samosaCase.position.set(0.55, 1.23, 0.06);
    for (let s = 0; s < 4; s++) {
        const samosa = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.19, 3), ca.samosaMat);
        samosa.position.set(0.35 + (s % 2) * 0.24, 1.13 + Math.floor(s / 2) * 0.12, 0.06 + (s % 2 === 0 ? -0.06 : 0.06));
        samosa.rotation.y = s * 0.9;
        g.add(samosa);
    }

    // Side wooden bench
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 1.2), ca.counterMat);
    bench.position.set(1.55, 0.21, 0.1); bench.castShadow = true;

    // Shopkeeper behind the counter facing +z
    const keeperShirt = ['#f8fafc', '#fde68a', '#bae6fd', '#fed7aa'][state.chaiStalls.length % 4];
    const keeperRig = createHumanRig({
        shirt: keeperShirt,
        pants: '#334155',
        vest: '#9a3412',
        mustache: true,
        scarf: '#f97316',
        role: 'chaiwala'
    });
    keeperRig.root.position.set(0, 0, -0.68);

    // Subtle ground ring in front of the stall
    const localFront = 1.35;
    const interactX = x + Math.sin(rotY) * localFront;
    const interactZ = z + Math.cos(rotY) * localFront;
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.05, 20), ca.ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.06, localFront);

    g.add(
        counter, counterTop, frontSign, canopy, canopyTrim,
        stove, burner, kettle, kettleLid, samosaCase, bench,
        keeperRig.root, ring
    );
    parent.add(g);

    const stallEntry = {
        x, z,
        interactX, interactZ,
        r: 3.6,
        cd: 0,
        destroyed: false,
        keeperRig,
        phase: state.chaiStalls.length * 1.3
    };
    state.chaiStalls.push(stallEntry);

    registerDestructibleShop({
        id: `tea_${Math.round(x)}_${Math.round(z)}`,
        type: 'tea',
        x, z, rotY,
        hw: 1.15, hd: 0.7,
        group: g,
        keeperRig,
        parts: {
            counter,
            roof: canopy,
            poles,
            sign: frontSign,
            furniture: [bench],
            items: [kettle, kettleLid, samosaCase, stove, burner, counterTop, canopyTrim],
            ring
        },
        onDestroy: () => {
            stallEntry.destroyed = true;
            if (keeperRig && keeperRig.root) keeperRig.root.visible = false;
        }
    });
}

export function tryEatChaiSamosa() {
    if (state.mode !== 'PLAYING' || !state.chaiStalls || state.chaiStalls.length === 0) return false;
    const p = state.player;
    if (!p) return false;

    const px = p.aircraft ? p.aircraft.x : (p.vehicle ? p.vehicle.x : p.x);
    const pz = p.aircraft ? p.aircraft.z : (p.vehicle ? p.vehicle.z : p.z);

    let near = null;
    let bestD = Infinity;
    for (let i = 0; i < state.chaiStalls.length; i++) {
        const st = state.chaiStalls[i];
        if (st.destroyed) continue;
        const d = dist2D(px, pz, st.interactX, st.interactZ);
        if (d < st.r && d < bestD) {
            bestD = d;
            near = st;
        }
    }
    if (!near) return false;

    if (p.vehicle || p.aircraft) {
        showToast('🚶 Exit vehicle to buy Chai & Samosa!', '#facc15');
        return true;
    }
    if (near.cd > 0) return true;

    if (state.cash < CHAI_COST) {
        sfx.denied();
        showToast('❌ Need ₹50 for Chai & Samosa!', '#f87171');
        return true;
    }
    if (p.hp >= p.maxHp) {
        showToast('💚 Health is already full!', '#4ade80');
        return true;
    }

    state.cash -= CHAI_COST;
    const oldHp = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + CHAI_HEAL);
    const gained = Math.round(p.hp - oldHp);
    near.cd = 1.4;

    sfx.cash();
    spawnBurst(p.x, 1.4, p.z, '#4ade80', 14, 7, 0.55);
    spawnComicPopup(p.x, 2.7, p.z, `☕ +${gained} HP (-₹50)`, '#4ade80');
    showToast(`☕ Hot Chai & Samosa! +${gained} HP (-₹50)`, '#4ade80');
    return true;
}

export function updateChaiStalls(dt) {
    if (!state.chaiStalls || state.chaiStalls.length === 0) return;
    const p = state.player;
    if (!p) return;

    const px = p.aircraft ? p.aircraft.x : (p.vehicle ? p.vehicle.x : p.x);
    const pz = p.aircraft ? p.aircraft.z : (p.vehicle ? p.vehicle.z : p.z);

    let nearest = null;
    let bestD = Infinity;
    for (let i = 0; i < state.chaiStalls.length; i++) {
        const st = state.chaiStalls[i];
        if (st.destroyed) continue;
        if (st.cd > 0) st.cd = Math.max(0, st.cd - dt);

        const d = dist2D(px, pz, st.interactX, st.interactZ);
        if (d < 36 && st.keeperRig && st.keeperRig.torso) {
            const t = state.time * 2.2 + st.phase;
            st.keeperRig.torso.rotation.y = Math.sin(t) * 0.14;
            if (st.keeperRig.armR) st.keeperRig.armR.rotation.x = -0.35 + Math.sin(t * 1.6) * 0.18;
        }
        if (d < st.r && d < bestD) {
            bestD = d;
            nearest = st;
        }
    }

    if (ui.chaiPromptPill) {
        if (nearest) {
            let txt = `☕ [E] Chai & Samosa — ₹${CHAI_COST} (+${CHAI_HEAL} HP)`;
            let insuff = false;
            if (p.vehicle || p.aircraft) {
                txt = '🚶 Exit vehicle to buy Chai & Samosa (₹50)';
            } else if (state.cash < CHAI_COST) {
                txt = `❌ Not enough cash for Chai & Samosa (₹${CHAI_COST})`;
                insuff = true;
            } else if (p.hp >= p.maxHp) {
                txt = '💚 Health Full — Chai & Samosa (₹50)';
            }
            ui.chaiPromptPill.textContent = txt;
            ui.chaiPromptPill.classList.add('visible');
            ui.chaiPromptPill.classList.toggle('insufficient', insuff);
        } else {
            ui.chaiPromptPill.classList.remove('visible', 'insufficient');
        }
    }
}
