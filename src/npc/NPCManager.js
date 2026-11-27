import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { clamp, dist2D, rand, randInt, pick } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { setNews, spawnComicPopup } from '../ui/Notifications.js';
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

export function spawnCashPickup(x, z, amount) {
    const { geos, mats, scene } = engine;
    const m = new THREE.Mesh(geos.note, mats.cash);
    m.scale.set(1.5, 1.5, 1.5);
    m.position.set(x, 0.75, z);
    scene.add(m);
    state.cashPickups.push({ mesh: m, x, z, amount, life: 32.0 });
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
    for (let i = state.cashPickups.length - 1; i >= 0; i--) {
        const cp = state.cashPickups[i];
        cp.life -= dt;
        cp.mesh.rotation.y += 3.2 * dt;
        cp.mesh.position.y = 0.72 + Math.sin(state.time * 4 + i) * 0.2;

        if (dist2D(px, pz, cp.x, cp.z) < 3.8) {
            state.cash += cp.amount;
            state.stats.cashCollected += cp.amount;
            sfx.cash();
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

