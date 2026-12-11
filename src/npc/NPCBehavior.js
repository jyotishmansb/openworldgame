import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { WORLD_HALF, BABU_OFFICE_POS, PARTY_HQ_POS } from '../config/constants.js';
import { clamp, lerp, dist2D, rand, pick, lerpAngle } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, spawnComicPopup } from '../ui/Notifications.js';
import { acquireBulletMesh, spawnBurst } from '../systems/Pools.js';
import { pointInsideBuilding, pushOutOfBuildings, sampleFlyoverSurface } from '../systems/Collision.js';
import { resetHumanRigPose } from '../entities/HumanRig.js';
import { spawnNpc, tryDropNpcCash } from './NPCManager.js';
import { addHeat, clearWantedStars, damagePlayer, damageVehicle, isSandRunActive, triggerRecovery } from '../police/WantedSystem.js';
import { damageKabzaWallSection, damageRajuMistri } from '../missions/KabzaMission.js';
import { MEDIA_INCIDENT_WEIGHTS, reportMediaIncident } from '../missions/PaperLeakMission.js';
import { checkBrawlMissionComplete } from '../missions/MissionManager.js';
import { engine, state } from '../core/State.js';

export function triggerNpcRagdoll(n, pushX, pushZ, upForce = 5.0, isHighSpeed = false) {
    n.state = 'DOWN';
    n.ragdollPhase = 'TUMBLE';
    n.vx = pushX;
    n.vz = pushZ;
    n.vy = upForce;
    n.rotVx = rand(-7.5, 7.5);
    n.rotVz = rand(-7.5, 7.5);
    n.rotVy = rand(-5.5, 5.5);
    n.hitFlash = 0.25;

    if (isHighSpeed) {
        sfx.scream();
        const screamWords = ['💀 BAAAP RE BAAAP!', '💥 KUCHAL DIYA!', '😱 AAAAAAAHHH!', '🚑 AMBULANCE BULAO!', '💀 HADD-PASLI EK!'];
        spawnComicPopup(n.x, n.y + 3.0, n.z, pick(screamWords), '#ef4444');
    } else {
        sfx.shout();
        const shoutWords = ['😱 ARREY BAAP RE!', '💥 AAAAAH!', '😱 OYE BACHAO!', '😡 GIRA DIYA!', '🤕 MERI KAMAR!', '😱 HEY BHAGWAN!', '💥 MARR GAYA!'];
        spawnComicPopup(n.x, n.y + 2.6, n.z, pick(shoutWords), '#f97316');
    }
}

export function triggerNpcStagger(n, pushX, pushZ) {
    n.state = 'DOWN';
    n.ragdollPhase = 'STAGGER';
    n.staggerTimer = rand(0.38, 0.52);
    n.vx = pushX * 0.72;
    n.vz = pushZ * 0.72;
    n.vy = 1.4;
    n.rotVx = -1.5;
    n.rotVz = rand(-1.2, 1.2);
    n.rotVy = rand(-1.0, 1.0);
    n.hitFlash = 0.22;

    sfx.shout();
    const staggerWords = ['😱 ARREY BAAP RE!', '💥 OOF!', '😡 DEKH KE CHALA!', '🤕 AYYO!', '🥊 ANDHA HAI KYA?!'];
    spawnComicPopup(n.x, n.y + 2.5, n.z, pick(staggerWords), '#f59e0b');
}

export function hitNpc(n, dmg, kbx, kbz, isHeavy = false, attackType = 'punch') {
    if (!n || (n.state === 'DOWN' && n.ragdollPhase !== 'STAGGER')) return;

    if (n.isBlocking && !isHeavy && attackType !== 'kick_heavy' && attackType !== 'counter' && attackType !== 'lathi_overhead') {
        n.hp -= Math.round(dmg * 0.2);
        n.hitFlash = 0.15;
        sfx.hit(true);
        spawnBurst(n.x, n.y + 1.2, n.z, '#94a3b8', 6, 6, 0.25);
        spawnComicPopup(n.x, n.y + 2.4, n.z, '🛡️ BLOCKED!', '#94a3b8');
        return;
    }

    if (n.isBlocking) {
        n.isBlocking = false;
        n.blockTimer = 0;
        spawnComicPopup(n.x, n.y + 2.5, n.z, '💥 GUARD BROKEN!', '#ef4444');
        isHeavy = true;
    }

    n.hp -= dmg;
    n.hitFlash = 0.22;
    if (n.hp <= 0) {
        n.defeatedByPlayer = true;
        tryDropNpcCash(n);
    }
    if (n.role === 'cop') {
        reportMediaIncident('FIGHTING_POLICE', n.x, n.z, MEDIA_INCIDENT_WEIGHTS.FIGHTING_POLICE, 'Fighting a police officer in public!');
    } else {
        reportMediaIncident('PUBLIC_FIGHT', n.x, n.z, MEDIA_INCIDENT_WEIGHTS.PUBLIC_FIGHT, 'Public street fight caught on camera!');
    }
    const kbMag = Math.hypot(kbx, kbz);

    if (isHeavy || n.hp <= 0 || kbMag > 7.0) {
        triggerNpcRagdoll(n, kbx, kbz, isHeavy ? (n.hp <= 0 ? 8.5 : 5.8) : 4.0, kbMag > 14.0);
    } else {
        triggerNpcStagger(n, kbx, kbz);
    }
}

export function findNearestCoverSpot(nx, nz, tx, tz) {
    let best = null, bestD = 22;
    for (const v of state.vehicles) {
        const dv = dist2D(nx, nz, v.x, v.z);
        if (dv < bestD) {
            const dx = v.x - tx, dz = v.z - tz;
            const len = Math.hypot(dx, dz) || 1;
            const cx = clamp(v.x + (dx / len) * (v.spec.radius + 1.4), -WORLD_HALF + 8, WORLD_HALF - 8);
            const cz = clamp(v.z + (dz / len) * (v.spec.radius + 1.4), -WORLD_HALF + 8, WORLD_HALF - 8);
            bestD = dv; best = { x: cx, z: cz };
        }
    }
    for (const b of state.buildings) {
        const dv = dist2D(nx, nz, b.x, b.z);
        if (dv < bestD + Math.max(b.w, b.d) * 0.5) {
            const dx = b.x - tx, dz = b.z - tz;
            const len = Math.hypot(dx, dz) || 1;
            const cx = clamp(b.x + (dx / len) * (b.w * 0.5 + 1.6), -WORLD_HALF + 8, WORLD_HALF - 8);
            const cz = clamp(b.z + (dz / len) * (b.d * 0.5 + 1.6), -WORLD_HALF + 8, WORLD_HALF - 8);
            if (!pointInsideBuilding(cx, cz, 0.7)) {
                bestD = dv; best = { x: cx, z: cz };
            }
        }
    }
    return best;
}

export function alertNpcsToGunfire(gx, gz, radius = 78) {
    let shoutedCount = 0;
    for (const n of state.npcs) {
        if (n.state === 'DOWN') continue;
        const d = dist2D(gx, gz, n.x, n.z);
        if (d > radius) continue;

        if (n.role === 'cop' && n.friendlyTimer <= 0) {
            n.state = 'FIGHT';
            if (d < 42) addHeat(4);
        } else if (n.role === 'goon') {
            if (d < 36) n.state = 'FIGHT';
        } else {
            n.panicLevel = Math.min(3, (n.panicLevel || 0) + 1);
            const away = Math.atan2(n.x - gx, n.z - gz);
            const roll = Math.random();
            if (n.panicLevel === 1 && d < 28 && roll < 0.25) {
                n.state = 'DUCK';
                n.duckTimer = rand(0.55, 1.25);
            } else if (roll < 0.55) {
                const cov = d < 55 ? findNearestCoverSpot(n.x, n.z, gx, gz) : null;
                if (cov) {
                    n.state = 'COVER';
                    n.coverX = cov.x; n.coverZ = cov.z;
                    n.duckTimer = rand(2.2, 4.0);
                } else {
                    n.state = 'FLEE';
                    n.fleeAngle = away + rand(-1.15, 1.15);
                    n.rerouteTimer = rand(0.9, 1.9);
                }
            } else {
                n.state = 'FLEE';
                n.fleeAngle = away + rand(-1.2, 1.2);
                n.rerouteTimer = rand(0.8, 1.8);
            }

            if (d < 38 && shoutedCount < 3 && Math.random() < 0.32) {
                shoutedCount++;
                sfx.shout();
                spawnComicPopup(n.x, 2.6, n.z, pick(['🔫 GOLI CHALI!', '😱 BHAGO!', '🙈 BACHAO!', '🚨 CHHUP JAO!', '😰 AMMA!']), '#f59e0b');
            }
        }
    }
}

export function updateNpcs(dt, px, py, pz) {
    const { geos, mats, scene } = engine;
    const p = state.player;
    let copCloseForBust = false;

    // Star-scaled police response manager (1★:1, 2★:3, 3★:5, 4★:7)
    if (state.stars > 0 && !isSandRunActive() && !state.pendingPoliceClear && !p.inRally) {
        state.copSpawnCd = Math.max(0, (state.copSpawnCd || 0) - dt);
        if (state.copSpawnCd <= 0) {
            state.copSpawnCd = 0.9;
            const targetCops = state.stars === 1 ? 1 : (state.stars === 2 ? 3 : (state.stars === 3 ? 5 : 7));
            let activeCops = 0;
            for (let k = 0; k < state.npcs.length; k++) {
                const c = state.npcs[k];
                if (c.role === 'cop' && c.state !== 'DOWN' && c.state !== 'DEPARTING' && c.friendlyTimer <= 0 && dist2D(px, pz, c.x, c.z) < 90) {
                    activeCops++;
                }
            }
            if (activeCops < targetCops) {
                const needed = Math.min(2, targetCops - activeCops);
                for (let s = 0; s < needed; s++) {
                    const ang = ((activeCops + s) / targetCops) * Math.PI * 2 + rand(-0.35, 0.35);
                    const rad = rand(24, 38);
                    const sx = clamp(px + Math.sin(ang) * rad, -WORLD_HALF + 14, WORLD_HALF - 14);
                    const sz = clamp(pz + Math.cos(ang) * rad, -WORLD_HALF + 14, WORLD_HALF - 14);
                    if (!pointInsideBuilding(sx, sz, 1.0)) {
                        const cop = spawnNpc('cop', sx, sz);
                        cop.state = 'FIGHT';
                        cop.approachAngle = ang;
                        activeCops++;
                    }
                }
            }
        }
    }

    if (state.pendingPoliceClear) {
        let stillNear = false;
        for (let k = 0; k < state.npcs.length; k++) {
            const c = state.npcs[k];
            if (c.role === 'cop' && c.state === 'DEPARTING' && c.bribed && dist2D(px, pz, c.x, c.z) < 26) {
                stillNear = true;
                break;
            }
        }
        if (!stillNear) {
            clearWantedStars();
            showToast('🤝 Police Team Accepted Bribe & Left! Wanted Cleared!', '#4ade80');
        }
    }

    for (let i = state.npcs.length - 1; i >= 0; i--) {
        const n = state.npcs[i];
        if (n.friendlyTimer > 0) n.friendlyTimer = Math.max(0, n.friendlyTimer - dt);
        if (n.attackCd > 0) n.attackCd = Math.max(0, n.attackCd - dt);
        if (n.attackAnim > 0) n.attackAnim = Math.max(0, n.attackAnim - dt);
        if (n.blockTimer > 0) n.blockTimer = Math.max(0, n.blockTimer - dt);
        else n.isBlocking = false;
        if (n.dodgeTimer > 0) n.dodgeTimer = Math.max(0, n.dodgeTimer - dt);

        if (n.hitFlash > 0) {
            n.hitFlash -= dt;
            n.rig.torso.material = n.hitFlash > 0 ? mats.hitFlash : n.rig.shirtMat;
        }

        // Guarantee dead NPCs never leave DOWN/REST to walk or slide while lying down
        if (n.hp <= 0 && n.state !== 'DOWN') {
            n.state = 'DOWN';
            n.ragdollPhase = 'REST';
            n.restTimer = 5.0;
            n.vx = 0;
            n.vz = 0;
            n.vy = 0;
        }

        if (n.state === 'DOWN') {
            if (n.ragdollPhase === 'STAGGER') {
                n.staggerTimer -= dt;
                n.x = clamp(n.x + n.vx * dt, -WORLD_HALF + 6, WORLD_HALF - 6);
                n.z = clamp(n.z + n.vz * dt, -WORLD_HALF + 6, WORLD_HALF - 6);
                pushOutOfBuildings(n, 0.65, false);

                n.vx *= Math.pow(0.18, dt);
                n.vz *= Math.pow(0.18, dt);

                n.rig.root.position.set(n.x, n.y, n.z);
                n.rig.root.rotation.x = lerp(n.rig.root.rotation.x, -0.65, dt * 9);
                n.rig.root.rotation.z = lerp(n.rig.root.rotation.z, n.rotVz * 0.25, dt * 8);

                n.rig.armL.rotation.x = -1.4 + Math.sin(state.time * 26) * 0.6;
                n.rig.armR.rotation.x = -1.4 - Math.sin(state.time * 26) * 0.6;
                n.rig.armL.rotation.z = -0.75; n.rig.armR.rotation.z = 0.75;

                n.rig.legL.rotation.x = Math.sin(state.time * 22) * 0.85;
                n.rig.legR.rotation.x = -Math.sin(state.time * 22) * 0.85;

                if (n.staggerTimer <= 0) {
                    n.ragdollPhase = 'TUMBLE';
                    n.vy = 1.2;
                    n.rotVx = -4.5;
                    sfx.hit(false);
                    sfx.shout();
                    spawnComicPopup(n.x, 1.9, n.z, pick(['💥 DHADAM!', '🤕 OOF!', '💥 GIRA!']), '#fb923c');
                }
            } else if (n.ragdollPhase === 'TUMBLE') {
                n.vy -= 26 * dt;
                n.x = clamp(n.x + n.vx * dt, -WORLD_HALF + 6, WORLD_HALF - 6);
                n.y = Math.max(0.22, n.y + n.vy * dt);
                n.z = clamp(n.z + n.vz * dt, -WORLD_HALF + 6, WORLD_HALF - 6);
                pushOutOfBuildings(n, 0.65, false);

                n.rig.root.position.set(n.x, n.y, n.z);

                n.rig.root.rotation.x += n.rotVx * dt;
                n.rig.root.rotation.y += n.rotVy * dt;
                n.rig.root.rotation.z += n.rotVz * dt;

                n.rig.armL.rotation.x = -1.8 + Math.sin(state.time * 18) * 0.8;
                n.rig.armR.rotation.x = -1.8 - Math.sin(state.time * 18) * 0.8;
                n.rig.legL.rotation.x = 0.9 * Math.sin(state.time * 15);
                n.rig.legR.rotation.x = -0.9 * Math.sin(state.time * 15);

                if (n.y <= 0.23) {
                    n.y = 0.23;
                    if (Math.abs(n.vy) > 3.0) {
                        n.vy = -n.vy * 0.32;
                        sfx.hit(false);
                        spawnBurst(n.x, 0.3, n.z, '#94a3b8', 6, 7, 0.2);
                    } else {
                        n.vy = 0;
                    }

                    const dampPow = n.hp <= 0 ? 0.008 : 0.04;
                    n.vx *= Math.pow(dampPow, dt);
                    n.vz *= Math.pow(dampPow, dt);
                    n.rotVx *= Math.pow(0.08, dt);
                    n.rotVz *= Math.pow(0.08, dt);
                    n.rotVy *= Math.pow(0.12, dt);

                    const settleSpd = n.hp <= 0 ? 1.2 : 0.6;
                    if (Math.hypot(n.vx, n.vz) < settleSpd && Math.abs(n.vy) < 0.8) {
                        n.ragdollPhase = 'REST';
                        n.vx = 0;
                        n.vz = 0;
                        n.vy = 0;
                        n.restTimer = n.hp <= 0 ? 6.0 : rand(1.2, 1.8);
                    }
                }
            } else if (n.ragdollPhase === 'REST') {
                n.restTimer -= dt;
                n.vx = 0;
                n.vz = 0;
                n.vy = 0;
                n.rig.root.position.set(n.x, 0.22, n.z);
                n.rig.root.rotation.x = lerp(n.rig.root.rotation.x, -Math.PI / 2, dt * 8);
                n.rig.root.rotation.z = lerp(n.rig.root.rotation.z, 0, dt * 8);

                n.rig.legL.rotation.set(0.1, 0, -0.3);
                n.rig.legR.rotation.set(0.1, 0, 0.3);
                n.rig.armL.rotation.set(-0.3, 0, -0.7);
                n.rig.armR.rotation.set(-0.3, 0, 0.7);

                if (n.hp > 0) {
                    n.rig.torso.rotation.x = Math.sin(state.time * 4) * 0.08;
                } else {
                    n.rig.torso.rotation.x = 0;
                }

                if (n.restTimer <= 0) {
                    if (n.hp <= 0) {
                        if (n.missionGoon) {
                            scene.remove(n.rig.root);
                            state.npcs.splice(i, 1);
                            if (state.mission) {
                                state.mission.goonsLeft--;
                                checkBrawlMissionComplete();
                            }
                        } else {
                            scene.remove(n.rig.root);
                            state.npcs.splice(i, 1);
                        }
                        continue;
                    } else {
                        n.ragdollPhase = 'GET_UP';
                        n.getUpTimer = 1.1;
                        sfx.shout();
                        const getUpShouts = ['😡 AB DEKH MAIN KYA KARTA HOON!', '🥊 CHHODUNGA NAHI TUJHE!', '😤 RUK TU ABHI!', '🤕 MERI KAMAR...'];
                        spawnComicPopup(n.x, 2.0, n.z, pick(getUpShouts), '#f59e0b');
                    }
                }
            } else if (n.ragdollPhase === 'GET_UP') {
                n.getUpTimer -= dt;
                const prog = 1.0 - (n.getUpTimer / 1.1);

                if (prog < 0.45) {
                    const t = prog / 0.45;
                    n.rig.root.position.y = lerp(0.22, 0.55, t);
                    n.rig.root.rotation.x = lerp(-Math.PI / 2, -0.7, t);
                    n.rig.armL.rotation.set(-1.1, 0, 0);
                    n.rig.armR.rotation.set(-1.1, 0, 0);
                    n.rig.legL.rotation.set(1.2, 0, 0);
                    n.rig.legR.rotation.set(1.2, 0, 0);
                } else {
                    const t = (prog - 0.45) / 0.55;
                    n.rig.root.position.y = lerp(0.55, 0, t);
                    n.rig.root.rotation.x = lerp(-0.7, 0, t);
                    n.rig.root.rotation.z = lerp(n.rig.root.rotation.z, 0, t);
                    n.rig.armL.rotation.set(lerp(-1.1, 0, t), 0, 0);
                    n.rig.armR.rotation.set(lerp(-1.1, 0, t), 0, 0);
                    n.rig.legL.rotation.set(lerp(1.2, 0, t), 0, 0);
                    n.rig.legR.rotation.set(lerp(1.2, 0, t), 0, 0);
                }

                if (n.getUpTimer <= 0) {
                    n.state = 'FIGHT';
                    n.ragdollPhase = null;
                    resetHumanRigPose(n.rig);
                    n.rig.root.position.y = 0;
                    n.rig.root.rotation.set(0, n.yaw, 0);
                    n.attackCd = 0.5;
                    n.blockTimer = 0.8;
                    n.isBlocking = true;
                }
            }
            continue;
        }

        if (p.vehicle && p.vehicle.y < 2.0) {
            const pv = p.vehicle;
            const pvSpd = Math.hypot(pv.vx, pv.vz);
            const dVeh = dist2D(pv.x, pv.z, n.x, n.z);
            const hitRadius = pv.spec.radius + 0.95;

            if (dVeh < hitRadius && pvSpd > 4.5) {
                const impactDmg = Math.round(pvSpd * 4.2 * (pv.spec.smash >= 3.0 ? 2.5 : 1.0));
                n.hp -= impactDmg;
                if (n.hp <= 0) {
                    n.defeatedByPlayer = true;
                    tryDropNpcCash(n);
                }

                const impactAngle = Math.atan2(n.z - pv.z, n.x - pv.x);
                const throwSpeed = pvSpd * (pv.spec.smash >= 3.0 ? 1.6 : 1.15) + rand(3, 7);
                const throwX = Math.cos(impactAngle) * throwSpeed + pv.vx * 0.4;
                const throwZ = Math.sin(impactAngle) * throwSpeed + pv.vz * 0.4;
                const upForce = Math.min(14, 4.0 + pvSpd * 0.38);

                triggerNpcRagdoll(n, throwX, throwZ, upForce, pvSpd > 14);

                sfx.crash(pv.spec.smash >= 3.0);
                state.shake = Math.max(state.shake, pv.spec.smash >= 3.0 ? 0.45 : 0.28);
                spawnBurst(n.x, 1.0, n.z, '#ef4444', 12, 10, 0.45);

                if (pv.spec.smash < 3.0) {
                    pv.vx *= 0.82;
                    pv.vz *= 0.82;
                }

                if (n.isPaperRally) {
                    reportMediaIncident('PUBLIC_FIGHT', n.x, n.z, 25, 'Plowed through a public rally crowd!');
                } else {
                    addHeat(pvSpd > 14 ? 18 : 10);
                }
                continue;
            }
        }

        const dToPlayer = dist2D(px, pz, n.x, n.z);

        if (dToPlayer >= 105 && !n.missionGoon && !n.isKabzaEnemy && !n.isSandMafia && !n.isPaperRally && !n.isAzadiProtester && !n.isElectionSupporter) {
            const visibleFar = dToPlayer < 135;
            if (n.rig.root.visible !== visibleFar) n.rig.root.visible = visibleFar;
            const driftSpd = n.state === 'FLEE' ? 4.8 : 2.0;
            n.x = clamp(n.x + Math.sin(n.yaw) * driftSpd * dt, -WORLD_HALF + 7, WORLD_HALF - 7);
            n.z = clamp(n.z + Math.cos(n.yaw) * driftSpd * dt, -WORLD_HALF + 7, WORLD_HALF - 7);
            if (visibleFar) {
                n.rig.root.position.set(n.x, n.y, n.z);
                n.rig.root.rotation.y = n.yaw;
            }
            continue;
        }
        if (!n.rig.root.visible) n.rig.root.visible = true;

        const isMidTier = dToPlayer >= 45 && !n.missionGoon;
        const chaseSpd = n.role === 'cop' ? 8.5 : (n.role === 'goon' ? 7.6 : 4.6);

        if (n.state === 'DUCK') {
            n.duckTimer -= dt;
            n.vx *= Math.exp(-10 * dt);
            n.vz *= Math.exp(-10 * dt);
            if (n.duckTimer <= 0) {
                n.state = 'FLEE';
                n.fleeAngle = Math.atan2(n.x - px, n.z - pz) + rand(-1.1, 1.1);
                n.rerouteTimer = rand(1.0, 2.0);
            }
        } else if (n.state === 'COVER' && !isMidTier) {
            const dCov = dist2D(n.x, n.z, n.coverX, n.coverZ);
            if (dCov > 1.25) {
                const cAng = Math.atan2(n.coverX - n.x, n.coverZ - n.z);
                n.yaw = lerpAngle(n.yaw, cAng, dt * 10);
                const covSpd = chaseSpd * (1.35 + (n.panicLevel || 0) * 0.14);
                n.vx = Math.sin(n.yaw) * covSpd;
                n.vz = Math.cos(n.yaw) * covSpd;
            } else {
                n.vx *= Math.exp(-12 * dt);
                n.vz *= Math.exp(-12 * dt);
                n.yaw = lerpAngle(n.yaw, Math.atan2(px - n.x, pz - n.z), dt * 6);
                n.duckTimer -= dt;
                if (n.duckTimer <= 0 || (n.panicLevel >= 3 && Math.random() < dt * 0.5)) {
                    if (n.role === 'cop' && n.coverReturnToFight && state.stars >= 4 && n.friendlyTimer <= 0) {
                        n.coverReturnToFight = false;
                        n.state = 'FIGHT';
                    } else {
                        n.state = 'FLEE';
                        n.fleeAngle = Math.atan2(n.x - px, n.z - pz) + rand(-1.2, 1.2);
                        n.rerouteTimer = rand(1.2, 2.2);
                    }
                }
            }
        } else if (n.state === 'DEPARTING') {
            n.departTimer = (n.departTimer || 0) - dt;
            const away = Math.atan2(n.x - px, n.z - pz);
            n.yaw = lerpAngle(n.yaw, away, dt * 8);
            const depSpd = chaseSpd * 0.9;
            n.vx = Math.sin(n.yaw) * depSpd;
            n.vz = Math.cos(n.yaw) * depSpd;
            if (n.departTimer <= 0 || dToPlayer > 54) {
                n.state = 'IDLE';
                n.bribed = false;
            }
        } else if (n.state === 'FLEE') {
            n.rerouteTimer -= dt;
            if (n.rerouteTimer <= 0) {
                n.rerouteTimer = rand(0.9, 2.1);
                const away = Math.atan2(n.x - px, n.z - pz);
                n.fleeAngle = away + rand(-1.25, 1.25);
                if (n.panicLevel > 0 && Math.random() < 0.25) n.panicLevel--;
            }
            if (!isMidTier) {
                for (const v of state.vehicles) {
                    const dv = dist2D(n.x, n.z, v.x, v.z);
                    if (dv < v.spec.radius + 3.2 && dv > 0.1) {
                        n.fleeAngle = lerpAngle(n.fleeAngle, Math.atan2(n.x - v.x, n.z - v.z), dt * 8);
                    }
                }
            }
            n.yaw = lerpAngle(n.yaw, n.fleeAngle, dt * 9);
            const fleeSpd = chaseSpd * (1.28 + Math.min(3, n.panicLevel || 1) * 0.16);
            n.vx = Math.sin(n.yaw) * fleeSpd;
            n.vz = Math.cos(n.yaw) * fleeSpd;
            if (dToPlayer > 78 && n.panicLevel <= 0) {
                n.state = 'IDLE';
            }
        } else if (n.state === 'FIGHT' || (n.role === 'cop' && state.stars > 0 && n.friendlyTimer <= 0) || (n.role === 'goon' && dToPlayer < 24)) {
            if (n.isKabzaEnemy && state.kabza) {
                const kp = state.kabza.plot;
                const raju = state.kabza.raju;
                const role = n.kabzaRole || 'player';

                // Saboteurs prioritize built wall sections unless player is right in front of them
                let handledKabza = false;
                if (role === 'saboteur' && dToPlayer > 5.2) {
                    let targetSec = null;
                    let bestSecD = Infinity;
                    for (const sec of kp.wallSections) {
                        if (sec.builtStage > 0 && !sec.destroyed) {
                            const ds = dist2D(n.x, n.z, sec.wx, sec.wz);
                            if (ds < bestSecD) { bestSecD = ds; targetSec = sec; }
                        }
                    }
                    if (targetSec) {
                        handledKabza = true;
                        const angS = Math.atan2(targetSec.wx - n.x, targetSec.wz - n.z);
                        n.yaw = lerpAngle(n.yaw, angS, dt * 8);
                        const attackRange = n.hasGun ? 9.5 : 2.8;
                        if (bestSecD > attackRange) {
                            n.vx = Math.sin(n.yaw) * chaseSpd;
                            n.vz = Math.cos(n.yaw) * chaseSpd;
                        } else {
                            n.vx *= 0.4; n.vz *= 0.4;
                            if (n.attackCd <= 0) {
                                n.attackCd = n.hasGun ? rand(1.1, 1.7) : rand(1.0, 1.5);
                                n.attackAnim = 0.28;
                                if (n.hasGun) {
                                    sfx.gunshot();
                                    const bMesh = acquireBulletMesh();
                                    bMesh.scale.set(1, 1, 1.4);
                                    bMesh.position.set(n.x, n.y + 1.4, n.z);
                                    state.bullets.push({
                                        mesh: bMesh, x: n.x, y: n.y + 1.4, z: n.z,
                                        vx: Math.sin(angS) * 105, vy: 0, vz: Math.cos(angS) * 105,
                                        life: 0.3, isCop: true, isKabzaBullet: true
                                    });
                                } else {
                                    sfx.hit(false);
                                    damageKabzaWallSection(targetSec, rand(6, 10), targetSec.wx, targetSec.wz);
                                    if (Math.random() < 0.35) spawnComicPopup(n.x, 2.5, n.z, '🔨 TOD DO!', '#ef4444');
                                }
                            }
                        }
                    }
                } else if (role === 'raju' && raju && raju.hp > 0 && dToPlayer > 4.8) {
                    handledKabza = true;
                    const dRaju = dist2D(n.x, n.z, raju.x, raju.z);
                    const angR = Math.atan2(raju.x - n.x, raju.z - n.z);
                    n.yaw = lerpAngle(n.yaw, angR, dt * 8);
                    const rangeR = n.hasGun ? 13.5 : 2.3;
                    if (dRaju > rangeR) {
                        n.vx = Math.sin(n.yaw) * chaseSpd;
                        n.vz = Math.cos(n.yaw) * chaseSpd;
                    } else {
                        n.vx *= 0.45; n.vz *= 0.45;
                        if (n.attackCd <= 0) {
                            n.attackCd = n.hasGun ? rand(1.2, 1.9) : rand(1.0, 1.5);
                            n.attackAnim = 0.28;
                            if (n.hasGun) {
                                sfx.gunshot();
                                const aimR = angR + rand(-0.09, 0.09);
                                const bMesh = acquireBulletMesh();
                                bMesh.scale.set(1, 1, 1.4);
                                bMesh.position.set(n.x, n.y + 1.4, n.z);
                                state.bullets.push({
                                    mesh: bMesh, x: n.x, y: n.y + 1.4, z: n.z,
                                    vx: Math.sin(aimR) * 105, vy: 0, vz: Math.cos(aimR) * 105,
                                    life: 0.36, isCop: true, isKabzaBullet: true
                                });
                            } else {
                                sfx.hit(false);
                                damageRajuMistri(rand(6, 10), raju.x, raju.z);
                            }
                        }
                    }
                } else if (n.hasGun && !p.vehicle && dToPlayer >= 5.5 && dToPlayer <= 26.0) {
                    handledKabza = true;
                    const angP = Math.atan2(px - n.x, pz - n.z);
                    n.yaw = lerpAngle(n.yaw, angP, dt * 8);
                    const sideYaw = n.yaw + (Math.PI / 2) * (n.combatCircleDir || 1);
                    n.vx = Math.sin(sideYaw) * (chaseSpd * 0.5) + Math.sin(n.yaw) * (dToPlayer > 14 ? chaseSpd * 0.45 : 0);
                    n.vz = Math.cos(sideYaw) * (chaseSpd * 0.5) + Math.cos(n.yaw) * (dToPlayer > 14 ? chaseSpd * 0.45 : 0);
                    if (Math.random() < dt * 0.45) n.combatCircleDir = -(n.combatCircleDir || 1);
                    if (n.attackCd <= 0) {
                        n.attackCd = rand(1.15, 1.85);
                        n.attackAnim = 0.25;
                        sfx.gunshot();
                        const aimAng = angP + rand(-0.08, 0.08);
                        spawnBurst(n.x + Math.sin(aimAng) * 0.8, n.y + 1.4, n.z + Math.cos(aimAng) * 0.8, '#fde047', 4, 6, 0.16);
                        const bMesh = acquireBulletMesh();
                        bMesh.scale.set(1, 1, 1.4);
                        bMesh.position.set(n.x, n.y + 1.4, n.z);
                        state.bullets.push({
                            mesh: bMesh, x: n.x, y: n.y + 1.4, z: n.z,
                            vx: Math.sin(aimAng) * 110, vy: 0, vz: Math.cos(aimAng) * 110,
                            life: 0.36, isCop: true, isKabzaBullet: true
                        });
                    }
                }

                if (handledKabza) {
                    // Skip default player melee block when handled above
                } else {
                    const ang = Math.atan2(px - n.x, pz - n.z);
                    n.yaw = lerpAngle(n.yaw, ang, dt * 7.5);
                    if (dToPlayer > 2.4) {
                        n.vx = Math.sin(n.yaw) * chaseSpd;
                        n.vz = Math.cos(n.yaw) * chaseSpd;
                    } else {
                        n.vx *= 0.4; n.vz *= 0.4;
                        if (n.attackCd <= 0 && !p.vehicle) {
                            n.attackCd = rand(0.95, 1.45);
                            n.attackAnim = 0.28;
                            sfx.hit(false);
                            damagePlayer(p.isBlocking ? 3 : 8);
                        }
                    }
                }
            } else {
                // Coordinated pursuit: spread flanking angles & intercept escape routes at 3★/4★
                let targetX = px, targetZ = pz;
                if (n.role === 'cop' && state.stars >= 2 && dToPlayer > 6.5) {
                    const spreadAng = n.approachAngle || 0;
                    const flankR = state.stars >= 4 ? 7.5 : 4.2;
                    targetX += Math.sin(spreadAng) * flankR;
                    targetZ += Math.cos(spreadAng) * flankR;
                    if (state.stars === 3) {
                        const bAng = Math.atan2(BABU_OFFICE_POS.x - px, BABU_OFFICE_POS.z - pz);
                        targetX += Math.sin(bAng) * 3.5;
                        targetZ += Math.cos(bAng) * 3.5;
                    } else if (state.stars >= 4) {
                        const nAng = Math.atan2(PARTY_HQ_POS.x - px, PARTY_HQ_POS.z - pz);
                        targetX += Math.sin(nAng) * 3.5;
                        targetZ += Math.cos(nAng) * 3.5;
                    }
                }
                const ang = Math.atan2(targetX - n.x, targetZ - n.z);
                n.yaw = lerpAngle(n.yaw, ang, dt * 7.5);
                const effChaseSpd = n.role === 'cop' && state.stars >= 3 ? chaseSpd * 1.12 : chaseSpd;

                if (!p.vehicle) {
                    // 4★ armed police firefight on foot with cover & strafing
                    if (n.role === 'cop' && state.stars >= 4 && dToPlayer >= 6.5 && dToPlayer <= 28.0) {
                        const sideYaw = n.yaw + (Math.PI / 2) * (n.combatCircleDir || 1);
                        n.vx = Math.sin(sideYaw) * (effChaseSpd * 0.55) + Math.sin(n.yaw) * (dToPlayer > 14 ? effChaseSpd * 0.45 : 0);
                        n.vz = Math.cos(sideYaw) * (effChaseSpd * 0.55) + Math.cos(n.yaw) * (dToPlayer > 14 ? effChaseSpd * 0.45 : 0);
                        if (Math.random() < dt * 0.5) n.combatCircleDir = -(n.combatCircleDir || 1);
                        if (Math.random() < dt * 0.18 && !isMidTier) {
                            const cov = findNearestCoverSpot(n.x, n.z, px, pz, 12);
                            if (cov) {
                                n.state = 'COVER';
                                n.coverX = cov.x; n.coverZ = cov.z;
                                n.duckTimer = rand(1.1, 1.8);
                                n.coverReturnToFight = true;
                            }
                        }
                        if (n.attackCd <= 0) {
                            n.attackCd = rand(1.1, 1.9);
                            n.attackAnim = 0.25;
                            sfx.gunshot();
                            const aimAng = Math.atan2(px - n.x, pz - n.z) + rand(-0.07, 0.07);
                            spawnBurst(n.x + Math.sin(aimAng) * 0.8, n.y + 1.4, n.z + Math.cos(aimAng) * 0.8, '#fde047', 5, 7, 0.18);
                            const cbMesh = acquireBulletMesh();
                            cbMesh.scale.set(1, 1, 1.5);
                            cbMesh.position.set(n.x, n.y + 1.4, n.z);
                            const bSpd = 115;
                            state.bullets.push({
                                mesh: cbMesh,
                                x: n.x, y: n.y + 1.4, z: n.z,
                                vx: Math.sin(aimAng) * bSpd, vy: 0, vz: Math.cos(aimAng) * bSpd,
                                life: 0.38, isCop: true
                            });
                        }
                    } else {
                        n.combatStance = (n.combatStance || 0) + dt * (n.combatCircleDir || 1) * 1.6;
                        const idealDist = n.combatDistance || 3.0;

                        if (dToPlayer > idealDist + 0.6) {
                            n.vx = Math.sin(n.yaw) * effChaseSpd;
                            n.vz = Math.cos(n.yaw) * effChaseSpd;
                        } else if (dToPlayer < idealDist - 0.6) {
                            n.vx = -Math.sin(n.yaw) * (effChaseSpd * 0.6);
                            n.vz = -Math.cos(n.yaw) * (effChaseSpd * 0.6);
                        } else {
                            const sideYaw = n.yaw + (Math.PI / 2) * (n.combatCircleDir || 1);
                            n.vx = Math.sin(sideYaw) * (effChaseSpd * 0.75);
                            n.vz = Math.cos(sideYaw) * (effChaseSpd * 0.75);

                            if (Math.random() < dt * 0.4) n.combatCircleDir = -(n.combatCircleDir || 1);
                            if (Math.random() < dt * 0.5 && n.blockTimer <= 0) {
                                n.isBlocking = true;
                                n.blockTimer = rand(0.5, 1.2);
                            }
                        }

                        if (dToPlayer < 3.5 && n.attackCd <= 0 && !n.isBlocking) {
                            n.attackCd = rand(1.0, 1.7);
                            n.attackAnim = 0.28;
                            n.attackType = Math.random() > 0.4 ? 'punch' : (Math.random() > 0.5 ? 'kick' : 'heavy_hook');

                            sfx.swing(false);

                            n.vx += Math.sin(n.yaw) * 4.0;
                        n.vz += Math.cos(n.yaw) * 4.0;

                        setTimeout(() => {
                            if (n.state === 'DOWN' || !state.player || state.player.vehicle) return;
                            const curDist = dist2D(state.player.x, state.player.z, n.x, n.z);
                            if (curDist < 3.2) {
                                const pl = state.player;

                                if (pl.isBlocking && pl.parryTimer > 0) {
                                    pl.parryTimer = 0;
                                    pl.counterReadyTimer = 1.0;
                                    sfx.hit(true);
                                    sfx.bribeSuccess();
                                    triggerNpcStagger(n, -Math.sin(n.yaw) * 6, -Math.cos(n.yaw) * 6);
                                    spawnComicPopup(pl.x, 2.6, pl.z, '⚡ PERFECT PARRY!', '#facc15');
                                    spawnComicPopup(n.x, 2.8, n.z, '😵 STUNNED!', '#38bdf8');
                                    return;
                                }

                                if (pl.isBlocking) {
                                    damagePlayer(Math.round(n.attackType === 'heavy_hook' ? 5 : 2));
                                    pl.guardRecoil = Math.max(pl.guardRecoil || 0, 1.0);
                                    pl.bodyRecoilX = Math.max(pl.bodyRecoilX || 0, 0.14);
                                    sfx.hit(true);
                                    spawnBurst(pl.x, 1.4, pl.z, '#94a3b8', 6, 6, 0.25);
                                    spawnComicPopup(pl.x, 2.5, pl.z, '🛡️ BLOCKED!', '#94a3b8');
                                    return;
                                }

                                const dmg = n.attackType === 'heavy_hook' ? 18 : (n.attackType === 'kick' ? 14 : 10);
                                damagePlayer(dmg);
                                pl.bodyRecoilX = Math.max(pl.bodyRecoilX || 0, n.attackType === 'heavy_hook' ? 0.42 : 0.26);
                                pl.combatStanceTimer = Math.max(pl.combatStanceTimer || 0, 2.0);
                                sfx.hit(false);
                                sfx.shout();
                                pl.vx += Math.sin(n.yaw) * (n.attackType === 'heavy_hook' ? 8.5 : 5.0);
                                pl.vz += Math.cos(n.yaw) * (n.attackType === 'heavy_hook' ? 8.5 : 5.0);
                                spawnComicPopup(pl.x, 2.5, pl.z, n.attackType === 'kick' ? '🦵 KICKED!' : '🥊 PUNCHED!', '#ef4444');
                            }
                        }, 130);
                    }

                    if (n.role === 'cop' && dToPlayer < 2.5 && state.stars > 0 && n.friendlyTimer <= 0) {
                        const pSpeed = p.vehicle ? Math.hypot(p.vehicle.vx, p.vehicle.vz) : Math.hypot(p.vx, p.vz);
                        if (pSpeed < 3.2 || p.isBlocking) {
                            copCloseForBust = true;
                        }
                    }
                    }
                } else {
                    if (dToPlayer >= 4.0 && dToPlayer <= 24.0) {
                        n.vx = Math.sin(n.yaw) * (chaseSpd * 0.35);
                        n.vz = Math.cos(n.yaw) * (chaseSpd * 0.35);

                        if (n.attackCd <= 0) {
                            n.attackCd = rand(1.3, 2.2);
                            n.attackAnim = 0.3;

                            if (n.role === 'cop' && state.stars >= 4) {
                                sfx.gunshot();
                                spawnBurst(n.x + Math.sin(n.yaw) * 0.8, n.y + 1.4, n.z + Math.cos(n.yaw) * 0.8, '#fde047', 6, 8, 0.2);
                                spawnComicPopup(n.x, 2.8, n.z, pick(['🚓 POLICE FIRING!', '🔫 THAM JAO!']), '#38bdf8');
                                const cbMesh = acquireBulletMesh();
                                cbMesh.scale.set(1, 1, 1.5);
                                cbMesh.position.set(n.x, n.y + 1.4, n.z);
                                const bSpd = 115;
                                state.bullets.push({
                                    mesh: cbMesh,
                                    x: n.x, y: n.y + 1.4, z: n.z,
                                    vx: Math.sin(ang) * bSpd, vy: 0, vz: Math.cos(ang) * bSpd,
                                    life: 0.38, isCop: true
                                });
                            } else {
                                sfx.swing(false);
                                spawnComicPopup(n.x, 2.6, n.z, pick(['🪨 PATHRAV!', '💥 RUK GAADI WALE!', '🪨 NIKAL BAHAR!']), '#f59e0b');
                                const stMesh = new THREE.Mesh(geos.stone, mats.stone);
                                stMesh.position.set(n.x, n.y + 1.2, n.z);
                                scene.add(stMesh);
                                const stSpd = rand(24, 32);
                                state.bombs.push({
                                    mesh: stMesh,
                                    x: n.x, y: n.y + 1.2, z: n.z,
                                    vx: Math.sin(ang) * stSpd, vy: rand(4.5, 7.5), vz: Math.cos(ang) * stSpd,
                                    fuse: 1.8, isStone: true, bounced: 0
                                });
                            }
                        }
                    } else if (dToPlayer > 24.0) {
                        n.vx = Math.sin(n.yaw) * chaseSpd;
                        n.vz = Math.cos(n.yaw) * chaseSpd;
                    } else {
                        n.vx = 0; n.vz = 0;
                        if (n.attackCd <= 0) {
                            n.attackCd = rand(0.8, 1.4);
                            n.attackAnim = 0.25;
                            sfx.hit(false);
                            damageVehicle(p.vehicle, 5);
                            spawnBurst(n.x, 1.2, n.z, '#fb923c', 5, 5, 0.2);
                            spawnComicPopup(n.x, 2.4, n.z, '🥊 KHIDKI TODO!', '#ef4444');
                        }
                    }
                }
            }
        } else if (n.isPaperRally || n.isAzadiProtester || n.isElectionSupporter) {
            n.vx = 0;
            n.vz = 0;
            if (n.rig && n.rig.armR) {
                n.rig.armR.rotation.x = -2.25 + Math.sin(state.time * 7.5 + n.x) * 0.45;
            }
            if ((n.isAzadiProtester || n.isElectionSupporter) && dToPlayer < 32) {
                n.sloganCd = (n.sloganCd || 0) - dt;
                if (n.sloganCd <= 0) {
                    n.sloganCd = rand(2.6, 5.2);
                    const cand = n.electionCandidate || 'CHAIWALA';
                    const txt = n.isElectionSupporter
                        ? pick([`🗳️ VOTE FOR ${cand}!`, `🙌 ${cand} ZINDABAD!`])
                        : pick(['✊ AZADI AZADI!', '📢 HUM LEKE RAHENGE AZADI!']);
                    const col = n.isElectionSupporter ? (cand === 'PAPPU' ? '#38bdf8' : '#4ade80') : '#ff7a18';
                    spawnComicPopup(n.x, 2.5, n.z, txt, col);
                }
            }
        } else {
            if (Math.random() < dt * 0.3) {
                n.yaw += rand(-1.2, 1.2);
            }
            n.vx = Math.sin(n.yaw) * (chaseSpd * 0.45);
            n.vz = Math.cos(n.yaw) * (chaseSpd * 0.45);
        }

        const surf = sampleFlyoverSurface(n.x, n.z, n.y);
        if (n.y > surf.h + 0.05) {
            n.vy -= 22 * dt;
            n.y = Math.max(surf.h, n.y + n.vy * dt);
        } else {
            n.y = surf.h;
            n.vy = 0;
        }

        n.x = clamp(n.x + n.vx * dt, -WORLD_HALF + 7, WORLD_HALF - 7);
        n.z = clamp(n.z + n.vz * dt, -WORLD_HALF + 7, WORLD_HALF - 7);
        pushOutOfBuildings(n, 0.7, false);

        if (!isMidTier && (n.state === 'FLEE' || n.state === 'COVER')) {
            for (let j = i - 1; j >= 0; j--) {
                const o = state.npcs[j];
                if (o.state === 'DOWN') continue;
                const dx = n.x - o.x, dz = n.z - o.z;
                const distSq = dx * dx + dz * dz;
                if (distSq < 0.72 && distSq > 0.0001) {
                    const d = Math.sqrt(distSq);
                    const push = (0.85 - d) * 0.5;
                    const nx = dx / d, nz = dz / d;
                    n.x += nx * push; n.z += nz * push;
                    o.x -= nx * push; o.z -= nz * push;
                    if ((n.panicLevel || 0) >= 2 && Math.random() < 0.025) {
                        triggerNpcStagger(n, nx * 4.5, nz * 4.5);
                        break;
                    }
                }
            }
            if (n.state === 'DOWN') continue;
        }

        n.rig.root.position.set(n.x, n.y, n.z);
        n.rig.root.rotation.y = n.yaw;

        const spd = Math.hypot(n.vx, n.vz);
        const isCrouchingCover = (n.state === 'DUCK') || (n.state === 'COVER' && spd < 1.2);
        if (isCrouchingCover && !isMidTier) {
            if (n.rig.pelvis) n.rig.pelvis.position.y = lerp(n.rig.pelvis.position.y, 0.58, dt * 14);
            if (n.rig.spine) n.rig.spine.rotation.set(lerp(n.rig.spine.rotation.x, 0.52, dt * 12), 0, 0);
            n.rig.legL.rotation.x = lerp(n.rig.legL.rotation.x, -0.75, dt * 12);
            n.rig.legR.rotation.x = lerp(n.rig.legR.rotation.x, -0.65, dt * 12);
            if (n.rig.kneeL) n.rig.kneeL.rotation.x = lerp(n.rig.kneeL.rotation.x, 1.25, dt * 12);
            if (n.rig.kneeR) n.rig.kneeR.rotation.x = lerp(n.rig.kneeR.rotation.x, 1.15, dt * 12);
            n.rig.armL.rotation.set(lerp(n.rig.armL.rotation.x, -2.15, dt * 14), 0, 0.35);
            n.rig.armR.rotation.set(lerp(n.rig.armR.rotation.x, -2.15, dt * 14), 0, -0.35);
            if (n.rig.elbowL) n.rig.elbowL.rotation.x = lerp(n.rig.elbowL.rotation.x, -1.65, dt * 14);
            if (n.rig.elbowR) n.rig.elbowR.rotation.x = lerp(n.rig.elbowR.rotation.x, -1.65, dt * 14);
        } else if (spd > 0.5) {
            if (n.rig.pelvis) n.rig.pelvis.position.y = lerp(n.rig.pelvis.position.y, 0.85, dt * 12);
            n.walkPhase += spd * dt * 1.25;
            const s = Math.sin(n.walkPhase);
            const c = Math.cos(n.walkPhase);
            const sw = s * 0.65;
            n.rig.legL.rotation.x = -sw; n.rig.legR.rotation.x = sw;
            if (!isMidTier) {
                if (n.rig.kneeL) n.rig.kneeL.rotation.x = Math.max(0, c) * 0.75 + 0.10;
                if (n.rig.kneeR) n.rig.kneeR.rotation.x = Math.max(0, -c) * 0.75 + 0.10;
                if (n.state === 'FLEE') {
                    n.rig.armL.rotation.set(-1.35 + sw * 0.6, 0, -0.25);
                    n.rig.armR.rotation.set(-1.35 - sw * 0.6, 0, 0.25);
                    if (n.rig.elbowL) n.rig.elbowL.rotation.x = -0.95;
                    if (n.rig.elbowR) n.rig.elbowR.rotation.x = -0.95;
                    if (n.rig.spine) n.rig.spine.rotation.set(0.18, -s * 0.18, 0);
                } else {
                    n.rig.armL.rotation.set(sw * 0.55, 0, 0); n.rig.armR.rotation.set(-sw * 0.55, 0, 0);
                    if (n.rig.elbowL) n.rig.elbowL.rotation.x = -0.25 - Math.max(0, -n.rig.armL.rotation.x) * 0.35;
                    if (n.rig.elbowR) n.rig.elbowR.rotation.x = -0.25 - Math.max(0, -n.rig.armR.rotation.x) * 0.35;
                    if (n.rig.spine) n.rig.spine.rotation.set(0.05, -s * 0.12, 0);
                }
            }
        } else {
            if (n.rig.pelvis) n.rig.pelvis.position.y = lerp(n.rig.pelvis.position.y, 0.85, dt * 10);
            n.rig.legL.rotation.x = lerp(n.rig.legL.rotation.x, 0, dt * 10);
            n.rig.legR.rotation.x = lerp(n.rig.legR.rotation.x, 0, dt * 10);
            if (!isMidTier) {
                if (n.rig.kneeL) n.rig.kneeL.rotation.x = lerp(n.rig.kneeL.rotation.x, 0.05, dt * 10);
                if (n.rig.kneeR) n.rig.kneeR.rotation.x = lerp(n.rig.kneeR.rotation.x, 0.05, dt * 10);
                n.rig.armL.rotation.set(lerp(n.rig.armL.rotation.x, 0, dt * 10), 0, 0);
                n.rig.armR.rotation.set(lerp(n.rig.armR.rotation.x, 0, dt * 10), 0, 0);
                if (n.rig.elbowL) n.rig.elbowL.rotation.x = lerp(n.rig.elbowL.rotation.x, -0.18, dt * 10);
                if (n.rig.elbowR) n.rig.elbowR.rotation.x = lerp(n.rig.elbowR.rotation.x, -0.18, dt * 10);
                if (n.rig.spine) {
                    n.rig.spine.rotation.x = lerp(n.rig.spine.rotation.x, 0, dt * 10);
                    n.rig.spine.rotation.y = lerp(n.rig.spine.rotation.y, 0, dt * 10);
                }
            }
        }

        if (n.attackAnim > 0) {
            const arc = Math.sin((1 - n.attackAnim / 0.28) * Math.PI);
            if (n.attackType === 'kick') {
                n.rig.legR.rotation.set(-1.55 * arc, 0, 0);
                if (n.rig.kneeR) n.rig.kneeR.rotation.x = 0.20;
                if (n.rig.spine) n.rig.spine.rotation.x = -0.22 * arc;
            } else if (n.attackType === 'heavy_hook') {
                n.rig.armR.rotation.set(-1.55 * arc, 0, 0.6 * arc);
                if (n.rig.elbowR) n.rig.elbowR.rotation.x = -1.15;
                if (n.rig.spine) n.rig.spine.rotation.y = -0.45 * arc;
            } else {
                n.rig.armR.rotation.set(-1.75 * arc, 0, 0);
                if (n.rig.elbowR) n.rig.elbowR.rotation.x = lerp(-1.3, -0.1, arc);
                if (n.rig.spine) n.rig.spine.rotation.y = -0.30 * arc;
            }
        } else if (n.isBlocking) {
            n.rig.armL.rotation.set(-1.1, 0, 0.45);
            n.rig.armR.rotation.set(-1.1, 0, -0.45);
            if (n.rig.elbowL) n.rig.elbowL.rotation.x = -1.4;
            if (n.rig.elbowR) n.rig.elbowR.rotation.x = -1.4;
        }
    }

    if (copCloseForBust && !p.inRally) {
        state.bustedMeter = Math.min(100, state.bustedMeter + dt * 26);
        ui.bustedWarnPill.textContent = `🚨 ARREST IMMINENT (${Math.round(state.bustedMeter)}%) — RUN OR BRIBE!`;
        ui.bustedWarnPill.classList.add('visible');
        if (state.bustedMeter >= 100) triggerRecovery('BUSTED');
    } else {
        state.bustedMeter = Math.max(0, state.bustedMeter - dt * 22);
        if (state.bustedMeter <= 0) {
            ui.bustedWarnPill.textContent = '🚨 COPS CLOSING IN — RUN OR BRIBE!';
            ui.bustedWarnPill.classList.remove('visible');
        }
    }
}

