import { ROADS, WORLD_WEST, WORLD_EAST, WORLD_HALF, BRIDGE_Z, WEST_BRIDGE_Z } from '../config/constants.js';
import { clamp, lerp, dist2D, rand, pick, lerpAngle } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { showToast, spawnComicPopup } from '../ui/Notifications.js';
import { acquireBulletMesh, spawnBurst, spawnVehicleEffectParticle } from '../systems/Pools.js';
import { pushOutOfBuildings, sampleFlyoverSurface } from '../systems/Collision.js';
import { resolveVehicleCollision, stepVehicleImpactMotion } from '../systems/VehicleCollision.js';
import { spawnVehicle } from '../entities/VehicleManager.js';
import { spawnNpc } from '../npc/NPCManager.js';
import { addHeat, damageVehicle, isSandRunActive, isPaperLeakActive, knockBarricade } from '../police/WantedSystem.js';
import { damageKabzaWallSection } from '../missions/KabzaMission.js';
import { engine, state } from '../core/State.js';

function updateVehicleDamageEffects(v, dt, px, pz) {
    if (!v || (!v.onFire && !v.dead)) return;
    const dToPlayer = dist2D(px, pz, v.x, v.z);

    if (v.dead) {
        if (v.wreckTimer > 0) v.wreckTimer = Math.max(0, v.wreckTimer - dt);
        if (v.wreckTimer <= 0) return;
    }

    // Distance-based LOD: skip far effects, throttle mid-distance
    if (dToPlayer > 95) return;
    const lodMult = dToPlayer > 50 ? 0.35 : 1.0;

    v._fxCd = (v._fxCd || 0) - dt * lodMult;
    if (v._fxCd > 0) return;

    const ex = v.dead ? v.x : (v.x + Math.sin(v.yaw) * (v.spec.halfL * 0.45));
    const ey = (v.y || 0) + (v.dead ? 0.45 : (v.spec.seatY || 1.0) * 0.85);
    const ez = v.dead ? v.z : (v.z + Math.cos(v.yaw) * (v.spec.halfL * 0.45));

    if (v.dead) {
        v._fxCd = 0.24;
        spawnVehicleEffectParticle(ex, ey, ez, 'flame');
        if (Math.random() < 0.5) spawnVehicleEffectParticle(ex, ey + 0.35, ez, 'darkSmoke');
    } else if (v.onFire || v.damageStage >= 3) {
        v._fxCd = 0.16;
        spawnVehicleEffectParticle(ex, ey, ez, 'flame');
        if (Math.random() < 0.65) spawnVehicleEffectParticle(ex, ey + 0.35, ez, 'smoke');
    } else if (v.damageStage === 2) {
        v._fxCd = 0.22;
        spawnVehicleEffectParticle(ex, ey, ez, 'darkSmoke');
    } else if (v.damageStage === 1) {
        v._fxCd = 0.36;
        spawnVehicleEffectParticle(ex, ey, ez, 'smoke');
    }
}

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
        updateVehicleDamageEffects(v, dt, px, pz);
        if (v === p.vehicle) continue;

        // Clean up cooled-down non-mission wrecks when far from player
        if (v.dead && v.wreckTimer <= 0 && !v.isKabzaVehicle && !v.isSandRival && dist2D(px, pz, v.x, v.z) > 75) {
            scene.remove(v.root);
            state.vehicles.splice(i, 1);
            continue;
        }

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

        if (v.stunTimer > 0 || v.dead) {
            v.vx *= Math.exp(-1.9 * dt);
            v.vz *= Math.exp(-1.9 * dt);
        } else if (v.isSandRival) {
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
                const spd = (!p.vehicle && dToP < 13) ? 0 : (v.isSandBlocker && dToP < 16 ? 8 : (v.kind === 'bike' ? 29 : 26));
                const leadAhead = v.isSandBlocker ? 1.15 : 0.45;
                const leadX = p.vehicle ? px + p.vehicle.vx * leadAhead : px;
                const leadZ = p.vehicle ? pz + p.vehicle.vz * leadAhead : pz;
                const targetYaw = (v.isSandBlocker && dToP < 16)
                    ? Math.atan2(leadX - v.x, leadZ - v.z) + Math.PI * 0.48
                    : Math.atan2(leadX - v.x, leadZ - v.z);
                v.yaw = lerpAngle(v.yaw, targetYaw, dt * 4.4);
                v.vx = lerp(v.vx, Math.sin(v.yaw) * spd, dt * 4.5);
                v.vz = lerp(v.vz, Math.cos(v.yaw) * spd, dt * 4.5);
            } else {
                v.vx *= Math.pow(0.08, dt); v.vz *= Math.pow(0.08, dt);
            }
        } else if (v.driver === 'KABZA_GOON' && state.kabza) {
            const kp = state.kabza.plot;
            const dToPlot = dist2D(v.x, v.z, kp.x, kp.z);
            const dToP = dist2D(v.x, v.z, px, pz);
            if ((dToPlot < 19.5 || dToP < 11.5) && !v.dismounted) {
                v.dismounted = true;
                v.driver = 'PARKED';
                v.vx = 0; v.vz = 0;
                const count = v.kabzaPassengers || 1;
                for (let gi = 0; gi < count; gi++) {
                    const mg = spawnNpc('goon', v.x + (gi - 0.5) * 2.5, v.z + 2.2);
                    mg.isKabzaEnemy = true;
                    mg.kabzaPlot = kp;
                    mg.kabzaWave = v.kabzaWave || state.kabza.wave;
                    mg.kabzaRole = gi === 0 ? 'player' : 'raju';
                    mg.hasGun = !!v.kabzaHasGun;
                    mg.hp = v.kabzaHasGun ? 90 : 75;
                    mg.maxHp = mg.hp;
                    mg.state = 'FIGHT';
                    if (mg.rig && mg.rig.gunMesh) mg.rig.gunMesh.visible = mg.hasGun;
                    if (mg.rig && mg.rig.lathiMesh) mg.rig.lathiMesh.visible = !mg.hasGun;
                }
            } else {
                const angK = Math.atan2(kp.x - v.x, kp.z - v.z);
                v.yaw = lerpAngle(v.yaw, angK, dt * 4.5);
                const spdK = v.kind === 'bike' ? 24 : 20;
                v.vx = lerp(v.vx, Math.sin(v.yaw) * spdK, dt * 4.5);
                v.vz = lerp(v.vz, Math.cos(v.yaw) * spdK, dt * 4.5);
            }
        } else if (v.driver === 'KABZA_BULLDOZER' && state.kabza) {
            if (v.hp <= 0) {
                v.dead = true;
                v.driver = 'PARKED';
                v.vx = 0; v.vz = 0;
                sfx.explosion();
                spawnBurst(v.x, (v.y || 0) + 1.5, v.z, '#f97316', 18, 12, 0.7);
                spawnComicPopup(v.x, (v.y || 0) + 3.2, v.z, '💥 BULLDOZER TABAH!', '#4ade80');
            } else {
                if (v.ramCd > 0) v.ramCd = Math.max(0, v.ramCd - dt);
                const kp = state.kabza.plot;
                let targetSec = null;
                let bestD = Infinity;
                for (const sec of kp.wallSections) {
                    if (sec.builtStage > 0 && !sec.destroyed) {
                        const ds = dist2D(v.x, v.z, sec.wx, sec.wz);
                        if (ds < bestD) { bestD = ds; targetSec = sec; }
                    }
                }
                const tx = targetSec ? targetSec.wx : kp.x;
                const tz = targetSec ? targetSec.wz : kp.z;
                const angD = Math.atan2(tx - v.x, tz - v.z);
                v.yaw = lerpAngle(v.yaw, angD, dt * 3.2);
                const spdD = v.ramCd > 0.8 ? -4.5 : (v.ramCd > 0 ? 5.0 : 11.5);
                v.vx = lerp(v.vx, Math.sin(v.yaw) * spdD, dt * 3.8);
                v.vz = lerp(v.vz, Math.cos(v.yaw) * spdD, dt * 3.8);
                if (v.scoop) v.scoop.rotation.x = -0.25 + Math.sin(state.time * 6) * 0.25;

                if (targetSec && bestD < 3.4 && v.ramCd <= 0) {
                    v.ramCd = 1.85;
                    sfx.crash(true);
                    state.shake = Math.max(state.shake, 0.35);
                    damageKabzaWallSection(targetSec, rand(26, 36), v.x, v.z);
                    spawnBurst(targetSec.wx, (targetSec.wy || 0) + 1.2, targetSec.wz, '#d97706', 10, 8, 0.45);
                }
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
        stepVehicleImpactMotion(v, dt, false);

        const groundH = sampleFlyoverSurface(v.x, v.z, v.y).h;
        if (v.y > groundH + 0.05 || (v.vy || 0) > 0.1) {
            v.vy = (v.vy || 0) - 26 * dt;
            v.y += v.vy * dt;
            v.grounded = false;
            if (v.y <= groundH) {
                v.y = groundH;
                v.vy = 0;
                v.grounded = true;
            }
        } else {
            v.y = groundH;
            v.vy = 0;
            v.grounded = true;
        }

        const dCam = dist2D(px, pz, v.x, v.z);
        const visFar = dCam < 155 || !!v.isKabzaVehicle || !!v.isSandRival || !!v.isPolicePatrol || v.missionTag === 'THEFT_TARGET';
        if (v.root.visible !== visFar) v.root.visible = visFar;
        if (!visFar) continue;

        v.root.position.set(v.x, v.y, v.z);
        v.root.rotation.y = v.yaw;
        const vibY = v.vibTimer > 0 ? Math.sin(state.time * 70) * (v.vibAmp || 0) : 0;
        const rollRad = v.rollAngle || 0;
        const rollHalfW = v.spec.halfW || 1.0;
        const rollRoofH = (v.spec.comHeight || 0.7) * 2.45;
        const rollLift = Math.max(0, -rollRoofH * Math.cos(rollRad)) + rollHalfW * Math.abs(Math.sin(rollRad)) * 0.85;
        v.body.position.y = vibY + rollLift;
        v.body.rotation.z = lerp(v.body.rotation.z, v.rollAngle || 0, Math.min(1, dt * 12));
        v.body.rotation.x = lerp(v.body.rotation.x, v.pitchKick || 0, Math.min(1, dt * 11));
        const vSpd = Math.hypot(v.vx, v.vz);
        v.wheels.forEach((w) => { w.rotation.x += vSpd * dt * 1.4; });

        if (v.kind === 'police' && v.beaconA && v.beaconB) {
            const alt = Math.floor(state.time * 11) % 2 === 0;
            v.beaconA.material = v.friendlyTimer > 0 ? mats.greenGlow : (alt ? mats.redGlow : mats.blueGlow);
            v.beaconB.material = v.friendlyTimer > 0 ? mats.greenGlow : (alt ? mats.blueGlow : mats.redGlow);
        }

        if (p.vehicle) {
            resolveVehicleCollision(p.vehicle, v, true);
        }
        // Lightweight NPC-vs-NPC pileup collisions only near player
        if (dist2D(px, pz, v.x, v.z) < 85) {
            for (let j = i - 1; j >= 0; j--) {
                const o = state.vehicles[j];
                if (!o || o === p.vehicle) continue;
                resolveVehicleCollision(v, o, false);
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

