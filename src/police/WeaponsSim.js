import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { dist2D, distToSeg2D, rand, pick } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { spawnComicPopup } from '../ui/Notifications.js';
import { flipBillboard } from '../utils/Textures.js';
import { spawnBurst } from '../systems/Pools.js';
import { pointInBuilding, sampleFlyoverSurface } from '../systems/Collision.js';
import { addHeat, damagePlayer, damageVehicle, knockBarricade } from '../police/WantedSystem.js';
import { damageKabzaWallSection, damageRajuMistri } from '../missions/KabzaMission.js';
import { MEDIA_INCIDENT_WEIGHTS, reportMediaIncident } from '../missions/PaperLeakMission.js';
import { spillSandCargo } from '../missions/SandMining.js';
import { hitNpc, alertNpcsToGunfire } from '../npc/NPCBehavior.js';
import { engine, _bulletPool, shockwaves, state } from '../core/State.js';

export function detonateBomb(bx, by, bz) {
    const { scene } = engine;
    sfx.explosion();
    alertNpcsToGunfire(bx, bz, 88);
    state.shake = Math.max(state.shake, 0.85);

    spawnBurst(bx, by + 1.0, bz, '#f97316', 22, 14, 0.7);
    spawnBurst(bx, by + 1.6, bz, '#ef4444', 18, 12, 0.6);
    spawnBurst(bx, by + 2.2, bz, '#fbbf24', 16, 16, 0.5);
    spawnBurst(bx, by + 1.0, bz, '#475569', 18, 9, 0.85);

    spawnComicPopup(bx, by + 3.2, bz, pick(['💥 BOOOOOOM!', '🔥 DHAMAKA!', '💥 EXPLOSION!']), '#f97316');

    const swMesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.0, 16, 12),
        new THREE.MeshBasicMaterial({ color: '#ff7a18', transparent: true, opacity: 0.72, depthWrite: false })
    );
    swMesh.position.set(bx, by + 0.6, bz);
    scene.add(swMesh);
    shockwaves.push({ mesh: swMesh, age: 0, maxAge: 0.42, maxRadius: 12.0 });

    const blastRadius = 14.0;

    for (const n of state.npcs) {
        if (n.state === 'DOWN') continue;
        const d = dist2D(bx, bz, n.x, n.z);
        if (d < blastRadius) {
            const factor = 1 - d / blastRadius;
            const dmg = 45 + factor * 75;
            const dirX = d > 0.1 ? (n.x - bx) / d : rand(-1, 1);
            const dirZ = d > 0.1 ? (n.z - bz) / d : rand(-1, 1);
            const pushSpd = 14 + factor * 22;
            n.vy = 8 + factor * 14;
            sfx.scream();
            hitNpc(n, dmg, dirX * pushSpd, dirZ * pushSpd, true);
        }
    }

    for (const v of state.vehicles) {
        if (v.dead) continue;
        const d = dist2D(bx, bz, v.x, v.z);
        if (d < blastRadius) {
            const factor = 1 - d / blastRadius;
            const dmg = Math.round(40 + factor * 45);
            damageVehicle(v, dmg, true);
            const dirX = d > 0.1 ? (v.x - bx) / d : rand(-1, 1);
            const dirZ = d > 0.1 ? (v.z - bz) / d : rand(-1, 1);
            v.vx += dirX * (9.5 * factor);
            v.vz += dirZ * (9.5 * factor);
            v.vy += 4.8 * factor;
        }
    }

    for (const bar of state.explodingBarrels) {
        if (!bar.exploded && dist2D(bx, bz, bar.x, bar.z) < blastRadius) {
            bar.exploded = true;
            setTimeout(() => {
                if (bar.mesh.parent) bar.mesh.parent.remove(bar.mesh);
                detonateBomb(bar.x, bar.y + 0.8, bar.z);
            }, 80);
        }
    }

    for (const b of state.barricades) {
        if (!b.knocked && dist2D(bx, bz, b.x, b.z) < blastRadius) {
            knockBarricade(b, (b.x - bx) * 2.5, (b.z - bz) * 2.5, 12);
        }
    }

    for (const v of state.vendors) {
        if (v.knockedTimer <= 0 && dist2D(bx, bz, v.x, v.z) < blastRadius) {
            v.knockedTimer = 14;
            spawnBurst(v.x, 1.5, v.z, '#f97316', 15, 12, 0.6);
            spawnComicPopup(v.x, 3.0, v.z, 'CART SMASHED!', '#fb923c');
        }
    }

    const p = state.player;
    if (p && p.invuln <= 0) {
        const pd = dist2D(bx, bz, p.x, p.z);
        if (pd < blastRadius) {
            const pFactor = 1 - pd / blastRadius;
            damagePlayer(Math.round(18 + pFactor * 42));
            p.vx += ((p.x - bx) / Math.max(0.5, pd)) * 12 * pFactor;
            p.vz += ((p.z - bz) / Math.max(0.5, pd)) * 12 * pFactor;
            p.vy += 6 * pFactor;
        }
    }

    reportMediaIncident('EXPLOSION', bx, bz, MEDIA_INCIDENT_WEIGHTS.EXPLOSION, 'Public explosion exposed your getaway!');
    addHeat(25);
}

export function updateBullets(dt) {
    for (let i = state.bullets.length - 1; i >= 0; i--) {
        const b = state.bullets[i];
        const prevX = b.x, prevZ = b.z;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.mesh.position.set(b.x, b.y, b.z);
        b.life -= dt;

        let hit = false;

        if (!b.isCop) {
            for (const n of state.npcs) {
                if (n.state === 'DOWN' && n.ragdollPhase !== 'STAGGER') continue;
                if (distToSeg2D(n.x, n.z, prevX, prevZ, b.x, b.z) < 1.15) {
                    const bSpd = Math.hypot(b.vx, b.vz) || 1;
                    const dirX = b.vx / bSpd, dirZ = b.vz / bSpd;
                    const dmg = 42;
                    const willDie = (n.hp - dmg) <= 0;
                    sfx.scream();
                    spawnBurst(b.x, b.y, b.z, '#ef4444', 9, 8, 0.30);
                    spawnBurst(b.x, b.y, b.z, '#fef08a', 4, 6, 0.16);
                    const kbForce = willDie ? 13.5 : (Math.random() < 0.45 ? 9.5 : 5.8);
                    hitNpc(n, dmg, dirX * kbForce, dirZ * kbForce, willDie || kbForce > 8.5, 'gunshot');
                    spawnComicPopup(n.x, 2.5, n.z, willDie ? '💀 DHAM!' : '💥 GOLI LAGI!', '#ef4444');
                    hit = true; break;
                }
            }

            if (!hit) {
                for (const v of state.vehicles) {
                    if (v === state.player.vehicle) continue;
                    if (dist2D(b.x, b.z, v.x, v.z) < v.spec.radius + 0.4) {
                        damageVehicle(v, 20);
                        sfx.bulletRicochet();
                        spawnBurst(b.x, b.y, b.z, '#fbbf24', 6, 8, 0.2);
                        spawnComicPopup(v.x, v.y + 1.8, v.z, 'PING!', '#fde047');
                        if (v.isPolicePatrol) addHeat(12);
                        if (v.isSandRival && v.hp <= 0 && state.player && state.player.vehicle && state.player.vehicle.kind === 'tipper') {
                            state.player.vehicle.mafiasEliminated = (state.player.vehicle.mafiasEliminated || 0) + 1;
                        }
                        hit = true; break;
                    }
                }
            }

            if (!hit) {
                for (const bar of state.explodingBarrels) {
                    if (!bar.exploded && dist2D(b.x, b.z, bar.x, bar.z) < 1.3) {
                        bar.exploded = true;
                        if (bar.mesh.parent) bar.mesh.parent.remove(bar.mesh);
                        detonateBomb(bar.x, bar.y + 0.8, bar.z);
                        hit = true; break;
                    }
                }
            }

            if (!hit) {
                for (const bar of state.barricades) {
                    if (!bar.knocked && dist2D(b.x, b.z, bar.x, bar.z) < 1.6) {
                        knockBarricade(bar, b.vx * 0.05, b.vz * 0.05, 6);
                        hit = true; break;
                    }
                }
            }

            if (!hit && state.vendors) {
                for (const vd of state.vendors) {
                    if (vd.knockedTimer <= 0 && dist2D(b.x, b.z, vd.x, vd.z) < 2.1) {
                        vd.knockedTimer = 14;
                        sfx.crash(false);
                        spawnBurst(vd.x, 1.4, vd.z, '#fb923c', 12, 10, 0.5);
                        spawnComicPopup(vd.x, 2.8, vd.z, '🛒 STALL HIT!', '#fb923c');
                        addHeat(4);
                        hit = true; break;
                    }
                }
            }

            if (!hit && state.billboards) {
                for (const bb of state.billboards) {
                    if (!bb.flipped && dist2D(b.x, b.z, bb.x, bb.z) < 3.6) {
                        flipBillboard(bb);
                        sfx.bulletRicochet();
                        spawnBurst(b.x, b.y, b.z, '#facc15', 10, 9, 0.45);
                        spawnComicPopup(bb.x, 6.5, bb.z, '🎯 HOARDING SHOT!', '#4ade80');
                        hit = true; break;
                    }
                }
            }
        } else {
            if (state.kabza) {
                const kp = state.kabza.plot;
                if (state.kabza.coverProps) {
                    for (const cp of state.kabza.coverProps) {
                        if (Math.abs(b.x - cp.x) < cp.hw && Math.abs(b.z - cp.z) < cp.hd) {
                            spawnBurst(b.x, b.y, b.z, '#cbd5e1', 4, 5, 0.16);
                            sfx.bulletRicochet();
                            hit = true;
                            break;
                        }
                    }
                }
                if (!hit) {
                    for (const sec of kp.wallSections) {
                        if (sec.builtStage > 0 && !sec.destroyed) {
                            const halfW = sec.axis === 'x' ? sec.len * 0.5 : 0.7;
                            const halfD = sec.axis === 'z' ? sec.len * 0.5 : 0.7;
                            if (Math.abs(b.x - sec.wx) < halfW && Math.abs(b.z - sec.wz) < halfD) {
                                damageKabzaWallSection(sec, 5, b.x, b.z);
                                sfx.bulletRicochet();
                                hit = true;
                                break;
                            }
                        }
                    }
                }
                const raju = state.kabza.raju;
                if (!hit && raju && raju.hp > 0 && dist2D(b.x, b.z, raju.x, raju.z) < 1.15) {
                    damageRajuMistri(8, b.x, b.z);
                    sfx.scream();
                    hit = true;
                }
            }
            const p = state.player;
            if (!hit && p && p.invuln <= 0) {
                const px = p.vehicle ? p.vehicle.x : p.x;
                const pz = p.vehicle ? p.vehicle.z : p.z;
                if (dist2D(b.x, b.z, px, pz) < (p.vehicle ? p.vehicle.spec.radius + 0.3 : 1.3)) {
                    if (p.vehicle) {
                        damageVehicle(p.vehicle, b.isMafia ? 6 : 14);
                        sfx.bulletRicochet();
                        spawnBurst(b.x, b.y, b.z, '#fbbf24', 6, 7, 0.2);
                    } else {
                        if (p.isBlocking) {
                            damagePlayer(3);
                            sfx.hit(true);
                            spawnComicPopup(p.x, 2.5, p.z, '🛡️ DEFLECTED!', '#38bdf8');
                        } else {
                            damagePlayer(10);
                            sfx.scream();
                            spawnComicPopup(p.x, 2.5, p.z, 'OUCH! BULLET!', '#ef4444');
                        }
                    }
                    hit = true;
                }
            }
        }

        if (!hit && pointInBuilding(b.x, b.z)) {
            spawnBurst(b.x, b.y, b.z, '#94a3b8', 5, 6, 0.18);
            sfx.bulletRicochet();
            hit = true;
        }

        if (hit || b.life <= 0) {
            b.mesh.visible = false;
            _bulletPool.push(b.mesh);
            state.bullets.splice(i, 1);
        }
    }
}

export function updateBombs(dt) {
    const { scene } = engine;
    for (let i = state.bombs.length - 1; i >= 0; i--) {
        const b = state.bombs[i];
        b.vy -= 22 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.mesh.position.set(b.x, Math.max(0.25, b.y), b.z);
        b.mesh.rotation.x += 8 * dt;
        b.mesh.rotation.y += 9 * dt;
        b.fuse -= dt;

        if (b.isStone) {
            const p = state.player;
            let stoneHit = false;
            if (p && p.vehicle) {
                if (dist2D(b.x, b.z, p.vehicle.x, p.vehicle.z) < p.vehicle.spec.radius + 0.4) {
                    damageVehicle(p.vehicle, 6);
                    sfx.bulletRicochet();
                    spawnBurst(b.x, b.y, b.z, '#fbbf24', 5, 6, 0.2);
                    spawnComicPopup(p.vehicle.x, p.vehicle.y + 1.8, p.vehicle.z, '🪨 DHADAM!', '#f59e0b');
                    stoneHit = true;
                }
            } else if (p && !p.vehicle) {
                if (dist2D(b.x, b.z, p.x, p.z) < 1.2) {
                    if (p.isBlocking) {
                        damagePlayer(2);
                        sfx.hit(true);
                        spawnComicPopup(p.x, 2.4, p.z, '🛡️ BLOCKED!', '#94a3b8');
                    } else {
                        damagePlayer(6);
                        sfx.hit(false);
                        spawnComicPopup(p.x, 2.4, p.z, '🪨 OUCH!', '#ef4444');
                    }
                    stoneHit = true;
                }
            }

            if (stoneHit || b.y <= 0.35 || b.fuse <= 0) {
                scene.remove(b.mesh);
                state.bombs.splice(i, 1);
            }
            continue;
        }

        b.vy -= 2 * dt;
        if (b.beepTimer !== undefined) {
            b.beepTimer -= dt;
            if (b.beepTimer <= 0) {
                b.beepTimer = Math.max(0.10, b.fuse * 0.22);
                sfx.bombBeep();
                if (b.mesh && b.mesh.material && b.mesh.material.emissive) {
                    b.mesh.material.emissiveIntensity = b.mesh.material.emissiveIntensity > 1.5 ? 0.6 : 2.8;
                }
            }
        }

        const bSurf = sampleFlyoverSurface(b.x, b.z, b.y + 0.5);
        if (b.y <= bSurf.h + 0.30) {
            b.y = bSurf.h + 0.30;
            b.vy = Math.abs(b.vy) > 1.8 ? -b.vy * 0.40 : 0;
            b.vx *= 0.62;
            b.vz *= 0.62;
            b.bounced++;
        }

        for (const v of state.vehicles) {
            if (v.dead || (state.player && v === state.player.vehicle)) continue;
            if (dist2D(b.x, b.z, v.x, v.z) < v.spec.radius + 0.3) {
                b.fuse = 0; break;
            }
        }

        if (b.fuse <= 0) {
            scene.remove(b.mesh);
            state.bombs.splice(i, 1);
            detonateBomb(b.x, b.y, b.z);
        }
    }
}

