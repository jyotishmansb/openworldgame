import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { NPC_CASH_DROP_CONFIG } from '../config/constants.js';
import { clamp, dist2D, rand, randInt, pick } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { showToast, setNews, spawnComicPopup } from '../ui/Notifications.js';
import { syncHUD } from '../ui/HUD.js';
import { flipBillboard, makeSignSprite } from '../utils/Textures.js';
import { spawnBurst } from '../systems/Pools.js';
import { createHumanRig } from '../entities/HumanRig.js';
import { addHeat } from '../police/WantedSystem.js';
import { engine, _cashNotePool, state } from '../core/State.js';

export function spawnNpc(role, x, z) {
    const { scene } = engine;
    let opts;
    if (role === 'cop') {
        opts = {
            role: 'cop',
            shirt: '#c29b61',
            pants: '#855b28',
            hat: 'policeCap',
            mustache: true,
            lathi: true,
            shoes: 'black',
            scale: 1.02
        };
    } else if (role === 'goon') {
        const goonStyle = randInt(0, 3);
        opts = {
            role: 'goon',
            shirt: pick(['#dc2626', '#111827', '#b91c1c', '#450a0a']),
            pants: pick(['#1e293b', '#0f172a', '#1e1b4b']),
            vest: goonStyle === 0 ? '#1f2937' : null,
            headband: pick(['#facc15', '#dc2626', '#ea580c', '#f97316']),
            glasses: Math.random() > 0.4,
            goldChain: true,
            mustache: Math.random() > 0.3,
            lathi: Math.random() > 0.5,
            shoes: 'black',
            scale: 1.04
        };
    } else {
        const arch = randInt(0, 4);
        if (arch === 0) {
            opts = {
                role: 'ped',
                shirt: pick(['#bae6fd', '#e0f2fe', '#f8fafc', '#ddd6fe']),
                pants: pick(['#1e293b', '#334155', '#1e1b4b']),
                tie: pick(['#1e3a8a', '#831843', '#064e3b', '#431407']),
                glasses: Math.random() > 0.4,
                mustache: Math.random() > 0.5,
                shoes: 'black',
                scale: 1.0
            };
        } else if (arch === 1) {
            opts = {
                role: 'ped',
                shirt: '#ffffff',
                pants: '#f8fafc',
                vest: pick(['#831843', '#1e3a8a', '#065f46', '#7c2d12']),
                scarf: pick(['#ff7a18', '#16a34a', '#2563eb']),
                hat: Math.random() > 0.5 ? 'gandhi' : null,
                mustache: true,
                shoes: 'black',
                scale: 1.03
            };
        } else if (arch === 2) {
            opts = {
                role: 'ped',
                shirt: pick(['#f59e0b', '#10b981', '#ec4899', '#38bdf8', '#8b5cf6']),
                pants: pick(['#1e3a8a', '#1e293b', '#3b82f6']),
                glasses: Math.random() > 0.5,
                shoes: 'white',
                scale: 0.98
            };
        } else if (arch === 3) {
            opts = {
                role: 'ped',
                gender: 'female',
                hairStyle: 'bun',
                shirt: pick(['#ec4899', '#f43f5e', '#8b5cf6', '#06b6d4', '#eab308']),
                pants: pick(['#fbcfe8', '#fecdd3', '#ddd6fe', '#fef08a']),
                scarf: pick(['#f43f5e', '#a855f7', '#0284c7', '#ea580c']),
                shoes: 'brown',
                scale: 0.96
            };
        } else {
            opts = {
                role: 'ped',
                shirt: pick(['#fed7aa', '#bbf7d0', '#fef08a', '#f5d0fe']),
                pants: '#f8fafc',
                mustache: Math.random() > 0.4,
                shoes: 'brown',
                scale: 1.0
            };
        }
    }

    const rig = createHumanRig(opts);
    rig.root.position.set(x, 0, z);
    scene.add(rig.root);

    const cashCfg = NPC_CASH_DROP_CONFIG[role] || NPC_CASH_DROP_CONFIG.ped;
    const carriesCash = Math.random() < cashCfg.chance;
    const cashDropAmount = carriesCash ? Math.round(randInt(cashCfg.min, cashCfg.max) / 10) * 10 : 0;

    const npc = {
        role,
        rig,
        x, y: 0, z,
        vx: 0, vy: 0, vz: 0,
        rotVx: 0, rotVy: 0, rotVz: 0,
        ragdollPhase: null,
        staggerTimer: 0,
        restTimer: 0,
        getUpTimer: 0,
        yaw: rand(0, Math.PI * 2),
        hp: role === 'goon' ? 65 : (role === 'cop' ? 75 : 40),
        maxHp: role === 'goon' ? 65 : (role === 'cop' ? 75 : 40),
        state: 'IDLE',
        downTimer: 0,
        hitFlash: 0,
        attackCd: 0,
        attackAnim: 0,
        friendlyTimer: 0,
        brave: role === 'ped' && Math.random() < 0.28,
        walkPhase: rand(0, 6.28),
        homeX: x, homeZ: z,
        missionGoon: false,
        cashDropAmount,
        cashDropped: false,
        defeatedByPlayer: false,
        combatStance: rand(0, 6.28),
        combatDistance: rand(2.4, 3.8),
        combatCircleDir: Math.random() > 0.5 ? 1 : -1,
        isBlocking: false,
        blockTimer: 0,
        dodgeTimer: 0,
        attackType: 'punch',
        panicLevel: 0,
        duckTimer: 0,
        coverX: 0,
        coverZ: 0,
        fleeAngle: 0,
        rerouteTimer: 0
    };
    state.npcs.push(npc);
    return npc;
}

const MAX_CASH_PICKUPS = 18;
const _cashLabelMatCache = new Map();

function getCashLabelMaterial(amount) {
    if (_cashLabelMatCache.has(amount)) return _cashLabelMatCache.get(amount);
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 48;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(6, 6, 116, 36, 10);
    ctx.fill();
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 22px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`₹${amount}`, 64, 25);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    _cashLabelMatCache.set(amount, mat);
    return mat;
}

function isAnyMissionActivated() {
    const pv = state.player && state.player.vehicle;
    const sandActive = !!(pv && pv.kind === 'tipper' && pv.sandMissionActive);
    return !!(state.kabza || state.paperLeak || state.airportMission || sandActive);
}

/** Drop a single cash pickup when a cash-carrying NPC is defeated by the player outside active missions. */
export function tryDropNpcCash(n) {
    if (!n || n.cashDropped || !n.defeatedByPlayer || n.hp > 0) return;
    if ((n.cashDropAmount || 0) <= 0) return;
    if (isAnyMissionActivated()) return;
    n.cashDropped = true;
    spawnCashPickup(n.x + rand(-0.65, 0.65), n.z + rand(-0.65, 0.65), n.cashDropAmount);
}

export function spawnCashPickup(x, z, amount) {
    const { geos, mats, scene } = engine;
    while (state.cashPickups.length >= MAX_CASH_PICKUPS) {
        const oldest = state.cashPickups.shift();
        if (oldest && oldest.mesh) scene.remove(oldest.mesh);
    }
    const grp = new THREE.Group();
    grp.position.set(x, 0.72, z);

    const noteMesh = new THREE.Mesh(geos.note, mats.cash);
    noteMesh.scale.set(1.5, 1.5, 1.5);
    grp.add(noteMesh);

    const label = new THREE.Sprite(getCashLabelMaterial(amount));
    label.position.set(0, 0.78, 0);
    label.scale.set(1.45, 0.55, 1);
    grp.add(label);

    scene.add(grp);
    state.cashPickups.push({ mesh: grp, noteMesh, x, z, amount, life: 28.0 });
}

export function updateCashNotes(dt) {
    for (let i = state.cashNotes.length - 1; i >= 0; i--) {
        const n = state.cashNotes[i];
        n.vy -= 16 * dt;
        n.mesh.position.x += n.vx * dt;
        n.mesh.position.y = Math.max(0.25, n.mesh.position.y + n.vy * dt);
        n.mesh.position.z += n.vz * dt;
        n.mesh.rotation.x += 8 * dt; n.mesh.rotation.y += 7 * dt;
        n.life -= dt;

        const nx = n.mesh.position.x, nz = n.mesh.position.z;
        let used = false;

        for (const v of state.vehicles) {
            if (v.isPolicePatrol && v.friendlyTimer <= 0 && dist2D(nx, nz, v.x, v.z) < 5.8) {
                v.friendlyTimer = 18.0;
                state.stats.bribesPaid++;
                state.heat = Math.max(0, state.heat - 20);
                addHeat(0);
                sfx.cash();
                spawnBurst(v.x, 2.4, v.z, '#4ade80', 14, 10, 0.55);
                if (!v.badge) {
                    v.badge = makeSignSprite('🫡 SALUTE SIR!', '#16a34a', '#ffffff');
                    v.badge.position.y = 4.2;
                    v.root.add(v.badge);
                }
                v.badge.visible = true;
                spawnComicPopup(v.x, 3.2, v.z, '🫡 BRIBED!', '#4ade80');
                setNews('BREAKING: Patrol jeep flips siren green and salutes fixer after sudden ₹500 rain!');
                used = true; break;
            }
        }

        if (!used) {
            for (const npc of state.npcs) {
                if (npc.role === 'cop' && npc.state !== 'DOWN' && npc.friendlyTimer <= 0 && dist2D(nx, nz, npc.x, npc.z) < 4.5) {
                    npc.friendlyTimer = 18.0;
                    npc.state = 'IDLE';
                    state.stats.bribesPaid++;
                    state.heat = Math.max(0, state.heat - 15);
                    addHeat(0);
                    sfx.cash();
                    spawnComicPopup(npc.x, 2.8, npc.z, '🫡 CHAI-PANI DONE!', '#4ade80');
                    used = true; break;
                }
            }
        }

        if (!used) {
            for (const vd of state.vendors) {
                if (vd.blockingTimer <= 1 && vd.knockedTimer <= 0 && dist2D(nx, nz, vd.x, vd.z) < 6.2) {
                    vd.blockingTimer = 16.0;
                    state.stats.bribesPaid++;
                    sfx.cash();
                    spawnBurst(vd.x, 2.0, vd.z, '#fb923c', 12, 9, 0.55);
                    spawnComicPopup(vd.x, 3.0, vd.z, `🛒 ${vd.label} ROADBLOCK!`, '#fb923c');
                    setNews(`TRAFFIC JAM: ${vd.label} cart rolls diagonally across avenue after generous tip!`);
                    used = true; break;
                }
            }
        }

        if (!used) {
            for (const b of state.barricades) {
                if (!b.knocked && b.friendlyTimer <= 0 && dist2D(nx, nz, b.x, b.z) < 5.5) {
                    b.friendlyTimer = 18.0;
                    state.stats.bribesPaid++;
                    sfx.cash();
                    spawnComicPopup(b.x, 2.4, b.z, '🫡 GATE OPEN!', '#4ade80');
                    used = true; break;
                }
            }
        }

        if (!used && state.billboards) {
            for (const bb of state.billboards) {
                if (!bb.flipped && dist2D(nx, nz, bb.x, bb.z) < 11.5) {
                    flipBillboard(bb);
                    state.stats.bribesPaid++;
                    state.influence = clamp(state.influence + 10, 0, 100);
                    sfx.cash();
                    spawnBurst(bb.x, 7.2, bb.z, '#4ade80', 16, 12, 0.6);
                    spawnComicPopup(bb.x, 8.5, bb.z, '🗳️ HOARDING FLIPPED! +10% INF', '#4ade80');
                    setNews('BREAKING: Rival hoarding painted over with Fixer election posters after ₹500 shower!');
                    used = true; break;
                }
            }
        }

        if (used || n.life <= 0) {
            n.mesh.visible = false;
            _cashNotePool.push(n.mesh);
            state.cashNotes.splice(i, 1);
        }
    }
}

export function updateCashPickups(dt, px, pz) {
    const { scene } = engine;
    const canCollect = !(state.player && state.player.aircraft);
    for (let i = state.cashPickups.length - 1; i >= 0; i--) {
        const cp = state.cashPickups[i];
        cp.life -= dt;
        if (cp.noteMesh) cp.noteMesh.rotation.y += 3.2 * dt;
        else cp.mesh.rotation.y += 3.2 * dt;
        cp.mesh.position.y = 0.72 + Math.sin(state.time * 4 + i) * 0.16;

        if (canCollect && dist2D(px, pz, cp.x, cp.z) < 3.0) {
            state.cash += cp.amount;
            state.stats.cashCollected += cp.amount;
            sfx.cash();
            syncHUD();
            showToast(`+₹${cp.amount}`, '#4ade80');
            spawnComicPopup(cp.x, 2.0, cp.z, `+₹${cp.amount}`, '#4ade80');
            scene.remove(cp.mesh);
            state.cashPickups.splice(i, 1);
            continue;
        }
        if (cp.life <= 0) {
            scene.remove(cp.mesh);
            state.cashPickups.splice(i, 1);
        }
    }
}

