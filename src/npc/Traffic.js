import { ROADS, WORLD_WEST, WORLD_EAST, WORLD_HALF, BRIDGE_Z, WEST_BRIDGE_Z } from '../config/constants.js';
import { clamp, lerp, dist2D, rand, pick, lerpAngle } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { showToast, spawnComicPopup } from '../ui/Notifications.js';
import { acquireBulletMesh, spawnBurst } from '../systems/Pools.js';
import { pushOutOfBuildings, sampleFlyoverSurface } from '../systems/Collision.js';
import { spawnVehicle } from '../entities/VehicleManager.js';
import { spawnNpc } from '../npc/NPCManager.js';
import { addHeat, isSandRunActive, isPaperLeakActive, knockBarricade } from '../police/WantedSystem.js';
import { engine, state } from '../core/State.js';

export function updateTrafficAndPoliceVehicles(dt, px, py, pz) {
    const { mats, scene } = engine;
    const p = state.player;

    const activePatrols = state.vehicles.filter(v => v.isPolicePatrol).length;
    const wantPatrols = state.stars >= 4 ? 4 : (state.stars === 3 ? 3 : (state.stars === 2 ? 1 : 0));
    if (activePatrols < wantPatrols && Math.random() < dt * 0.65) {
        const ang = rand(0, Math.PI * 2);
        let sx = clamp(px + Math.sin(ang) * 65, -WORLD_HALF + 18, WORLD_HALF - 18);
        let sz = clamp(pz + Math.cos(ang) * 65, -WORLD_HALF + 18, WORLD_HALF - 18);
        const nrx = ROADS.reduce((b, r) => Math.abs(r - sx) < Math.abs(b - sx) ? r : b);
        const nrz = ROADS.reduce((b, r) => Math.abs(r - sz) < Math.abs(b - sz) ? r : b);
        if (Math.abs(nrx - sx) < Math.abs(nrz - sz)) sx = nrx; else sz = nrz;
        const pj = spawnVehicle('police', sx, sz, Math.atan2(px - sx, pz - sz), true);
        pj.driver = 'POLICE';
        pj.isPolicePatrol = true;
    }

    for (let i = state.vehicles.length - 1; i >= 0; i--) {
        const v = state.vehicles[i];
        if (v === p.vehicle) continue;

        if (v.friendlyTimer > 0) {
            v.friendlyTimer = Math.max(0, v.friendlyTimer - dt);
            if (v.friendlyTimer <= 0 && v.badge && v.missionTag !== 'THEFT_TARGET') v.badge.visible = false;
        }
        if (v.stunTimer > 0) v.stunTimer = Math.max(0, v.stunTimer - dt);
        if (v.scaredTimer > 0) v.scaredTimer = Math.max(0, v.scaredTimer - dt);

        if (v.isPolicePatrol && state.stars === 0 && v.friendlyTimer <= 0 && dist2D(px, pz, v.x, v.z) > 95) {
            scene.remove(v.root);
            state.vehicles.splice(i, 1);
            continue;
        }

        let jammed = false;
        for (const f of state.bandhFlares) if (dist2D(v.x, v.z, f.x, f.z) < f.radius + 3.0) jammed = true;
        for (const vd of state.vendors) if (vd.blockingTimer > 0 && vd.knockedTimer <= 0 && dist2D(v.x, v.z, vd.x, vd.z) < 6.8) jammed = true;

        if (v.isSandRival) {
            if (v.shootCd > 0) v.shootCd = Math.max(0, v.shootCd - dt);
            if (!jammed && v.stunTimer <= 0) {
                const dToP = dist2D(v.x, v.z, px, pz);
                if (!p.vehicle && dToP < 16 && !v.dismounted) {
                    v.dismounted = true;
                    const count = v.kind === 'suv' ? 2 : 1;
                    for (let gi = 0; gi < count; gi++) {
                        const mg = spawnNpc('goon', v.x + (gi - 0.5) * 3, v.z + 2.5);
                        mg.isSandMafia = true;
                        mg.state = 'FIGHT';
                    }
                    showToast('🔫 Mafia goons dismounted! Gun them down!', '#f87171');
                }
                const spd = (!p.vehicle && dToP < 13) ? 0 : (v.kind === 'bike' ? 29 : 25);
                const leadX = p.vehicle ? px + p.vehicle.vx * 0.45 : px;
                const leadZ = p.vehicle ? pz + p.vehicle.vz * 0.45 : pz;
                v.yaw = lerpAngle(v.yaw, Math.atan2(leadX - v.x, leadZ - v.z), dt * 4.4);
                v.vx = lerp(v.vx, Math.sin(v.yaw) * spd, dt * 4.5);
                v.vz = lerp(v.vz, Math.cos(v.yaw) * spd, dt * 4.5);

                if (dToP < 34 && v.shootCd <= 0) {
                    v.shootCd = v.kind === 'bike' ? rand(1.1, 1.7) : rand(0.9, 1.45);
                    const aimAng = Math.atan2(px - v.x, pz - v.z) + rand(-0.08, 0.08);
                    const mbMesh = acquireBulletMesh();
                    mbMesh.scale.set(1, 1, 1.8);
                    mbMesh.position.set(v.x, v.y + 1.45, v.z);
                    mbMesh.rotation.y = aimAng;
                    state.bullets.push({
                        mesh: mbMesh,
                        x: v.x, y: v.y + 1.45, z: v.z,
                        vx: Math.sin(aimAng) * 110,
                        vy: 0,
                        vz: Math.cos(aimAng) * 110,
                        life: 0.42,
                        isCop: true,
                        isMafia: true
                    });
                    sfx.gunshot();
                }
            } else {
                v.vx *= Math.pow(0.08, dt); v.vz *= Math.pow(0.08, dt);
            }
        } else if (v.driver === 'POLICE') {
            if (!jammed && v.stunTimer <= 0) {
                let tx = px, tz = pz, spd = state.stars >= 4 ? 29 : (state.stars === 3 ? 26 : 19);
                if (v.friendlyTimer > 0) {
                    const foe = state.vehicles.find(o => o !== v && o.isPolicePatrol && o.friendlyTimer <= 0);
                    if (foe) { tx = foe.x; tz = foe.z; spd = 27; }
                    else { tx = px - Math.sin(p.yaw) * 14; tz = pz - Math.cos(p.yaw) * 14; spd = 12; }
                } else if (p.inRally || state.stars <= 1 || isSandRunActive() || state.pendingPoliceClear) {
                    v.yaw += Math.sin(state.time * 2 + i) * 1.4 * dt;
                    tx = v.x + Math.sin(v.yaw) * 15; tz = v.z + Math.cos(v.yaw) * 15; spd = 10;
                }
                const dToTarget = dist2D(v.x, v.z, tx, tz);
                if (!p.vehicle && v.friendlyTimer <= 0 && !p.inRally && state.stars >= 3 && dToTarget < 11) {
                    spd = 0;
                    const maxCops = state.stars >= 4 ? 7 : 5;
                    if (Math.random() < dt * 0.45 && state.npcs.filter(n => n.role === 'cop' && n.state !== 'DOWN' && n.state !== 'DEPARTING').length < maxCops) {
                        spawnNpc('cop', v.x - Math.cos(v.yaw) * 3, v.z + Math.sin(v.yaw) * 3).state = 'FIGHT';
                    }
                }
                if (v.x > 289 && v.x < 301) spd *= 0.35;
                v.yaw = lerpAngle(v.yaw, Math.atan2(tx - v.x, tz - v.z), dt * 3.8);
                v.vx = lerp(v.vx, Math.sin(v.yaw) * spd, dt * 4.5);
                v.vz = lerp(v.vz, Math.cos(v.yaw) * spd, dt * 4.5);
            } else {
                v.vx *= Math.pow(0.08, dt); v.vz *= Math.pow(0.08, dt);
            }
        } else if (v.driver === 'NPC') {
            if (dist2D(v.x, v.z, px, pz) < 7.5 && py < 2.2) jammed = true;
            for (const r of state.rallies) if (dist2D(v.x, v.z, r.x, r.z) < r.radius + 3.0) jammed = true;

            let spd = jammed ? 0 : (v.kind === 'cycle' ? 8.5 : (v.kind === 'truck' ? 11 : (v.kind === 'bike' ? 17 : 13.5)));
            if (v.scaredTimer > 0) spd *= 1.45;
            v.vx = Math.sin(v.yaw) * spd;
            v.vz = Math.cos(v.yaw) * spd;

            if (v.isWestIslandTraffic) {
                if (Math.abs(v.z - WEST_BRIDGE_Z) < 6 && Math.abs(v.x + 620) < 1.8 && Math.random() < 0.03) {
                    v.yaw = pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]);
                }
                if (v.x > -224) { v.x = -226; v.yaw = -Math.PI / 2; }
                if (v.x < -782) { v.x = -780; v.yaw = Math.PI / 2; }
                if (v.z < -96) { v.z = -94; v.yaw = 0; }
                if (v.z > 146) { v.z = 144; v.yaw = Math.PI; }
            } else if (v.isIslandTraffic) {
                if (Math.abs(v.z - BRIDGE_Z) < 6 && (Math.abs(v.x - 620) < 1.8 || Math.abs(v.x - 750) < 1.8) && Math.random() < 0.03) {
                    v.yaw = pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]);
                }
                if (v.x < 224) { v.x = 226; v.yaw = Math.PI / 2; }
                if (v.x > 828) { v.x = 826; v.yaw = -Math.PI / 2; }
                if (v.z < -164) { v.z = -162; v.yaw = 0; }
                if (v.z > 118) { v.z = 116; v.yaw = Math.PI; }
            } else {
                for (const rx of ROADS) {
                    for (const rz of ROADS) {
                        if (Math.abs(v.x - rx) < 1.4 && Math.abs(v.z - rz) < 1.4 && Math.random() < 0.018) {
                            v.yaw = pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]);
                        }
                    }
                }
                if (v.x < -WORLD_HALF + 10) v.x = WORLD_HALF - 12;
                if (v.x > WORLD_HALF - 10) v.x = -WORLD_HALF + 12;
                if (v.z < -WORLD_HALF + 10) v.z = WORLD_HALF - 12;
                if (v.z > WORLD_HALF - 10) v.z = -WORLD_HALF + 12;
            }
        } else {
            v.vx *= Math.pow(0.06, dt);
            v.vz *= Math.pow(0.06, dt);
        }

        v.x = clamp(v.x + v.vx * dt, WORLD_WEST + 8, WORLD_EAST - 8);
        v.z = clamp(v.z + v.vz * dt, -WORLD_HALF + 8, WORLD_HALF - 8);
        pushOutOfBuildings(v, v.spec.radius, false);
        v.y = sampleFlyoverSurface(v.x, v.z, v.y).h;

        v.root.position.set(v.x, v.y, v.z);
        v.root.rotation.y = v.yaw;
        const vSpd = Math.hypot(v.vx, v.vz);
        v.wheels.forEach((w) => { w.rotation.x += vSpd * dt * 1.4; });

        if (v.kind === 'police' && v.beaconA && v.beaconB) {
            const alt = Math.floor(state.time * 11) % 2 === 0;
            v.beaconA.material = v.friendlyTimer > 0 ? mats.greenGlow : (alt ? mats.redGlow : mats.blueGlow);
            v.beaconB.material = v.friendlyTimer > 0 ? mats.greenGlow : (alt ? mats.blueGlow : mats.redGlow);
        }

        if (p.vehicle && Math.abs(p.vehicle.y - v.y) < 2.2) {
            const pv = p.vehicle;
            const d = dist2D(pv.x, pv.z, v.x, v.z);
            const minD = pv.spec.radius + v.spec.radius;
            if (d < minD && d > 0.01) {
                const nx = (v.x - pv.x) / d, nz = (v.z - pv.z) / d;
                const ov = minD - d;
                const ratio = pv.spec.mass / (pv.spec.mass + v.spec.mass);
                v.x += nx * ov * ratio; v.z += nz * ov * ratio;
                pv.x -= nx * ov * (1 - ratio); pv.z -= nz * ov * (1 - ratio);

                const relSpd = Math.hypot(pv.vx - v.vx, pv.vz - v.vz);
                if (relSpd > 8) {
                    const heavyHit = pv.spec.smash >= 3.0;
                    sfx.crash(heavyHit);
                    state.shake = Math.max(state.shake, heavyHit ? 0.55 : 0.3);
                    spawnBurst((pv.x + v.x) / 2, 1.3, (pv.z + v.z) / 2, '#facc15', 8, 10, 0.45);
                    v.vx += nx * relSpd * ratio * 1.3;
                    v.vz += nz * relSpd * ratio * 1.3;
                    v.stunTimer = heavyHit ? 1.8 : 0.7;
                    if (heavyHit && v.isSandRival) {
                        v.hp -= Math.round(relSpd * 3.8);
                        spawnComicPopup(v.x, 3.0, v.z, '💥 MAFIA RAMMED!', '#f97316');
                        if (v.hp <= 0) {
                            pv.mafiasEliminated = (pv.mafiasEliminated || 0) + 1;
                            spawnBurst(v.x, v.y + 1.4, v.z, '#f97316', 22, 13, 0.7);
                            sfx.explosion();
                            spawnComicPopup(v.x, 3.4, v.z, '🔥 MAFIA WRECKED!', '#ef4444');
                            scene.remove(v.root);
                            state.vehicles.splice(i, 1);
                            continue;
                        }
                    } else if (heavyHit && v.isPolicePatrol) {
                        spawnComicPopup(v.x, 3.0, v.z, `${pv.spec.icon} FLIPPED COP!`, '#38bdf8');
                    }
                    if (!heavyHit) {
                        pv.vx *= 0.78; pv.vz *= 0.78;
                        pv.hp = Math.max(0, pv.hp - (v.isPolicePatrol ? 9 : 4));
                    }
                    if (isPaperLeakActive()) {
                        state.paperLeak.mediaAttention = Math.min(100, state.paperLeak.mediaAttention + 12);
                    } else if (!v.isSandRival) {
                        addHeat(v.isPolicePatrol ? 10 : 3);
                    }
                }
            }
        }
    }
}

export function updateBarricades(dt, px, py, pz) {
    const p = state.player;
    for (const b of state.barricades) {
        if (b.friendlyTimer > 0) {
            b.friendlyTimer = Math.max(0, b.friendlyTimer - dt);
            b.mesh.rotation.y = lerp(b.mesh.rotation.y, b.rot + 1.35, dt * 6);
            continue;
        }
        if (b.knocked) {
            b.vy -= 26 * dt;
            b.x += b.vx * dt; b.y = Math.max(0.25, b.y + b.vy * dt); b.z += b.vz * dt;
            b.vx *= Math.pow(0.18, dt); b.vz *= Math.pow(0.18, dt);
            b.mesh.position.set(b.x, b.y, b.z);
            b.mesh.rotation.x += b.rx * dt; b.mesh.rotation.z += b.rz * dt;
            continue;
        }
        if (p.vehicle && py < 2.2 && dist2D(px, pz, b.x, b.z) < p.vehicle.spec.radius + 2.3) {
            const pv = p.vehicle;
            const mult = pv.spec.smash >= 3.0 ? 2.2 : 1.1;
            knockBarricade(b, pv.vx * mult, pv.vz * mult, pv.spec.smash >= 3.0 ? 11 : 6.5);
            sfx.crash(pv.spec.smash >= 3.0);
            if (pv.spec.smash < 3.0) {
                pv.vx *= 0.72; pv.vz *= 0.72;
                pv.hp = Math.max(0, pv.hp - 5);
            }
        }
    }
}

