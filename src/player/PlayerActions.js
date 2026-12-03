import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { WORLD_HALF, COSTS, CDS } from '../config/constants.js';
import { clamp, dist2D, rand, pick } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { showToast, setNews, spawnComicPopup } from '../ui/Notifications.js';
import { makeSignSprite } from '../utils/Textures.js';
import { acquireCashNoteMesh, spawnBurst } from '../systems/Pools.js';
import { createHumanRig } from '../entities/HumanRig.js';
import { clearWantedStars, withdrawAllPolice } from '../police/WantedSystem.js';
import { ui } from '../ui/DOM.js';
import { engine, state } from '../core/State.js';

export function getStreetBribeCost() {
    return state.stars === 1 ? 500 : (state.stars === 2 ? 1500 : 0);
}

export function tryStreetPoliceBribe() {
    if (state.mode !== 'PLAYING' || !state.player) return false;
    if (state.stars !== 1 && state.stars !== 2) return false;
    if (state.pendingPoliceClear) return false;

    const p = state.player;
    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;

    let nearestCop = null;
    let bestD = Infinity;
    const activeCops = [];
    for (let i = 0; i < state.npcs.length; i++) {
        const n = state.npcs[i];
        if (n.role === 'cop' && n.state !== 'DOWN' && n.state !== 'DEPARTING' && n.friendlyTimer <= 0) {
            activeCops.push(n);
            const d = dist2D(px, pz, n.x, n.z);
            if (d < bestD) { bestD = d; nearestCop = n; }
        }
    }
    if (!nearestCop || bestD > 10.5) return false;

    const fee = getStreetBribeCost();
    if (state.cash < fee) {
        sfx.denied();
        showToast(`❌ Need ₹${fee.toLocaleString()} to bribe the police!`, '#f87171');
        return true;
    }

    state.cash -= fee;
    state.stats.bribesPaid++;
    sfx.bribeSuccess();
    spawnBurst(px, 1.5, pz, '#4ade80', 10, 6, 0.5);
    const py = p.vehicle ? p.vehicle.y : p.y;
    for (let ci = 0; ci < 5; ci++) {
        const angC = (ci / 5) * Math.PI * 2 + rand(-0.3, 0.3);
        const m = acquireCashNoteMesh();
        m.position.set(px + Math.sin(angC) * 0.9, py + 1.6, pz + Math.cos(angC) * 0.9);
        state.cashNotes.push({
            mesh: m,
            vx: Math.sin(angC) * rand(2.2, 4.2),
            vy: rand(2.5, 4.2),
            vz: Math.cos(angC) * rand(2.2, 4.2),
            life: 1.8
        });
    }

    if (state.stars === 1) {
        nearestCop.state = 'DEPARTING';
        nearestCop.departTimer = 8.0;
        nearestCop.friendlyTimer = 10.0;
        nearestCop.bribed = true;
        spawnComicPopup(nearestCop.x, 2.7, nearestCop.z, '🤝 CHAI-PAANI ACCEPTED!', '#4ade80');
        clearWantedStars();
        showToast(`💸 Officer Bribed (-₹${fee.toLocaleString()})! Wanted Cleared!`, '#4ade80');
        setNews('CORRUPTION WATCH: Constable accepts roadside chai-paani, looks the other way!');
    } else {
        for (const cop of activeCops) {
            cop.state = 'DEPARTING';
            cop.departTimer = 2.8;
            cop.friendlyTimer = 10.0;
            cop.bribed = true;
        }
        withdrawAllPolice(8.0);
        state.pendingPoliceClear = true;
        spawnComicPopup(nearestCop.x, 2.8, nearestCop.z, '🤝 TEAM SETTLED! LEAVING...', '#4ade80');
        showToast(`💸 Police Team Paid Off (-₹${fee.toLocaleString()})! Clearing once they leave...`, '#4ade80');
        setNews('POLICE UNION: 3-man patrol squad settles dispute on the spot!');
    }
    return true;
}

export function updateStreetPoliceBribe() {
    if (!ui.policeBribePill) return;
    if (state.mode !== 'PLAYING' || !state.player || (state.stars !== 1 && state.stars !== 2) || state.pendingPoliceClear) {
        ui.policeBribePill.classList.remove('visible', 'insufficient');
        return;
    }
    const p = state.player;
    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;

    let nearCop = false;
    for (let i = 0; i < state.npcs.length; i++) {
        const n = state.npcs[i];
        if (n.role === 'cop' && n.state !== 'DOWN' && n.state !== 'DEPARTING' && n.friendlyTimer <= 0) {
            if (dist2D(px, pz, n.x, n.z) <= 10.5) { nearCop = true; break; }
        }
    }
    if (!nearCop) {
        ui.policeBribePill.classList.remove('visible', 'insufficient');
        return;
    }
    const fee = getStreetBribeCost();
    const label = state.stars === 1 ? 'BRIBE POLICE' : 'BRIBE POLICE TEAM';
    if (state.cash < fee) {
        ui.policeBribePill.textContent = `❌ Need ₹${fee.toLocaleString()} to ${label}`;
        ui.policeBribePill.classList.add('visible', 'insufficient');
    } else {
        ui.policeBribePill.textContent = `💸 [E] ${label} — ₹${fee.toLocaleString()}`;
        ui.policeBribePill.classList.add('visible');
        ui.policeBribePill.classList.remove('insufficient');
    }
}

export function triggerBribe() {
    if (state.mode !== 'PLAYING') return;
    const p = state.player;
    if (!p || p.bribeCd > 0) return;
    if (state.stars >= 3) {
        showToast("🚫 Police won't take street bribes at 3★+! Reach Babu's or Neta's House!", '#f87171');
        return;
    }
    if (state.cash < COSTS.BRIBE) {
        showToast('Need ₹500 to toss a Cash Bribe!', '#f87171');
        return;
    }

    state.cash -= COSTS.BRIBE;
    p.bribeCd = CDS.BRIBE;
    sfx.throwBribe();

    const bx = p.vehicle ? p.vehicle.x : p.x;
    const bz = p.vehicle ? p.vehicle.z : p.z;
    for (const cp of state.checkpoints) {
        if (dist2D(bx, bz, cp.x, cp.z) < 22 && cp.openTimer <= 0 && cp.brokenTimer <= 0) {
            cp.openTimer = 15.0;
            state.stats.bribesPaid++;
            sfx.bribeSuccess();
            spawnComicPopup(cp.x, 3.2, cp.z, '📄 FAKE ROYALTY PASS ISSUED!', '#4ade80');
            showToast('📄 Checkpost Bribed! Fake Royalty Pass opened the barrier!', '#4ade80');
            return;
        }
    }

    const originX = p.vehicle ? p.vehicle.x : p.x;
    const originY = (p.vehicle ? p.vehicle.y : p.y) + 1.6;
    const originZ = p.vehicle ? p.vehicle.z : p.z;
    const yaw = p.vehicle ? p.vehicle.yaw : p.yaw;
    const baseVx = p.vehicle ? p.vehicle.vx * 0.25 : p.vx * 0.25;
    const baseVz = p.vehicle ? p.vehicle.vz * 0.25 : p.vz * 0.25;

    [-0.45, -0.15, 0.15, 0.45].forEach((off) => {
        const a = yaw + off;
        const m = acquireCashNoteMesh();
        m.position.set(originX + Math.sin(a) * 1.1, originY, originZ + Math.cos(a) * 1.1);
        state.cashNotes.push({
            mesh: m,
            vx: Math.sin(a) * rand(3.5, 6.0) + baseVx,
            vy: rand(2.8, 4.2),
            vz: Math.cos(a) * rand(3.5, 6.0) + baseVz,
            life: 1.8
        });
    });

    showToast('💸 Cash Bribe Thrown! Cops & Vendors responding!', '#4ade80');
}

export function triggerBandhFlare() {
    if (state.mode !== 'PLAYING') return;
    const { scene } = engine;
    const p = state.player;
    if (!p || p.flareCd > 0) return;
    if (state.cash < COSTS.FLARE) {
        showToast('Need ₹500 for Instant Bandh Flare!', '#f87171');
        return;
    }

    state.cash -= COSTS.FLARE;
    p.flareCd = CDS.FLARE;
    sfx.bandhFlare();

    const ox = p.vehicle ? p.vehicle.x : p.x;
    const oz = p.vehicle ? p.vehicle.z : p.z;
    const yaw = p.vehicle ? p.vehicle.yaw : p.yaw;
    const fx = clamp(ox - Math.sin(yaw) * 5.8, -WORLD_HALF + 12, WORLD_HALF - 12);
    const fz = clamp(oz - Math.cos(yaw) * 5.8, -WORLD_HALF + 12, WORLD_HALF - 12);

    const g = new THREE.Group();
    g.position.set(fx, 0, fz);
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(7.2, 8.2, 24),
        new THREE.MeshBasicMaterial({ color: '#f97316', side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.14;
    g.add(ring);

    const protesters = [];
    for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2;
        const rad = rand(2.2, 6.5);
        const rig = createHumanRig({ shirt: pick(['#f97316', '#ef4444', '#facc15', '#ffffff']), pants: '#1e293b', scale: 0.92 });
        rig.root.position.set(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
        if (i % 2 === 0) {
            const pl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.08), new THREE.MeshStandardMaterial({ color: '#fffbeb' }));
            pl.position.set(0, 2.75, 0);
            rig.root.add(pl);
        }
        g.add(rig.root);
        protesters.push({ rig, phase: rand(0, 6.28) });
    }

    const sp = makeSignSprite(pick(['📢 CHAKKA JAM!', '🚩 INSTANT BANDH!', '🪧 NO TAX!']), '#dc2626', '#ffffff');
    sp.position.set(0, 4.6, 0);
    g.add(sp);
    scene.add(g);

    state.bandhFlares.push({ group: g, x: fx, z: fz, radius: 8.6, life: 14.0, protesters });
    spawnBurst(fx, 1.4, fz, '#fb923c', 16, 11, 0.75);
    showToast('📢 INSTANT BANDH! Chasing Police Gridlocked!', '#fb923c');
    setNews('BREAKING: Flash-mob Bandh erupts in middle of avenue — police vans trapped in gridlock!');
}

export function triggerHornOrBell() {
    if (state.mode !== 'PLAYING') return;
    const p = state.player;
    if (!p) return;
    if (p.vehicle) {
        const v = p.vehicle;
        if (sfx.carHorn) sfx.carHorn(v.spec.hornType);
        else sfx.whistle();
        const label = v.kind === 'cycle' ? '🔔 TRING-TRING!' : (v.kind === 'truck' ? '📯 HORN OK PLEASE!' : (v.kind === 'police' ? '🚨 POLICE SIREN!' : '🚨 MOVE IT!'));
        spawnComicPopup(v.x, v.y + 3.2, v.z, label, '#38bdf8');
        state.npcs.forEach((n) => {
            if (n.role === 'ped' && n.state !== 'DOWN' && dist2D(v.x, v.z, n.x, n.z) < 20) n.state = 'FLEE';
        });
        state.vehicles.forEach((ov) => {
            if (ov !== v && ov.driver === 'NPC' && dist2D(v.x, v.z, ov.x, ov.z) < 24) ov.scaredTimer = 2.4;
        });
    } else {
        sfx.whistle();
        spawnComicPopup(p.x, 2.7, p.z, 'OYE! SIDE DO!', '#fde047');
        state.npcs.forEach((n) => {
            if (n.role === 'ped' && n.state !== 'DOWN' && dist2D(p.x, p.z, n.x, n.z) < 16) n.state = 'FLEE';
        });
    }
}

