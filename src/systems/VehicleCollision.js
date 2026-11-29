import { clamp, normAngle, rand } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { spawnBurst } from './Pools.js';
import { spawnComicPopup } from '../ui/Notifications.js';
import { addHeat, isPaperLeakActive } from '../police/WantedSystem.js';
import { MEDIA_INCIDENT_WEIGHTS, reportMediaIncident } from '../missions/PaperLeakMission.js';
import { spillSandCargo } from '../missions/SandMining.js';
import { state } from '../core/State.js';

// 2D Oriented Bounding Box SAT overlap test (zero allocations)
function testObbOverlap(ax, az, aYaw, aHw, aHl, bx, bz, bYaw, bHw, bHl) {
    const as = Math.sin(aYaw), ac = Math.cos(aYaw);
    const bs = Math.sin(bYaw), bc = Math.cos(bYaw);
    const dx = bx - ax, dz = bz - az;

    // 4 candidate axes: aRight, aFwd, bRight, bFwd
    const axesX = [ac, as, bc, bs];
    const axesZ = [-as, ac, -bs, bc];

    let minOverlap = Infinity;
    let bestNx = 0, bestNz = 1;

    for (let i = 0; i < 4; i++) {
        const ux = axesX[i], uz = axesZ[i];
        const dist = Math.abs(dx * ux + dz * uz);
        const rA = aHw * Math.abs(ac * ux - as * uz) + aHl * Math.abs(as * ux + ac * uz);
        const rB = bHw * Math.abs(bc * ux - bs * uz) + bHl * Math.abs(bs * ux + bc * uz);
        const overlap = rA + rB - dist;
        if (overlap <= 0) return null;
        if (overlap < minOverlap) {
            minOverlap = overlap;
            const sign = (dx * ux + dz * uz) >= 0 ? 1 : -1;
            bestNx = ux * sign;
            bestNz = uz * sign;
        }
    }
    return { nx: bestNx, nz: bestNz, overlap: minOverlap };
}

export function resolveVehicleCollision(a, b, isPlayerInvolved) {
    if (!a || !b || a === b) return false;
    if (Math.abs(a.y - b.y) > 2.4) return false;

    const sa = a.spec, sb = b.spec;
    const dx = b.x - a.x, dz = b.z - a.z;
    const maxR = sa.radius + sb.radius + 1.2;
    if (dx * dx + dz * dz > maxR * maxR) return false;

    const hit = testObbOverlap(
        a.x, a.z, a.yaw, sa.halfW || sa.radius * 0.55, sa.halfL || sa.radius * 0.9,
        b.x, b.z, b.yaw, sb.halfW || sb.radius * 0.55, sb.halfL || sb.radius * 0.9
    );
    if (!hit) return false;

    const { nx, nz, overlap } = hit;
    const invMa = 1 / Math.max(0.3, sa.mass || 1.5);
    const invMb = 1 / Math.max(0.3, sb.mass || 1.5);
    const invSum = invMa + invMb;

    // Positional separation weighted by inverse mass (clamped to avoid visual snapping)
    const clampedOverlap = Math.min(overlap, 0.9);
    const sepA = clampedOverlap * (invMa / invSum);
    const sepB = clampedOverlap * (invMb / invSum);
    a.x -= nx * sepA;
    a.z -= nz * sepA;
    b.x += nx * sepB;
    b.z += nz * sepB;

    // Pairwise cooldown prevents multi-frame impulse stacking while touching
    const now = state.time;
    const cdA = a.hitCooldowns && a.hitCooldowns.get(b.id);
    if (cdA && now < cdA) {
        // Gentle velocity match along normal if still pressing together
        const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (vn < 0) {
            a.vx += nx * vn * (invMa / invSum);
            a.vz += nz * vn * (invMa / invSum);
            b.vx -= nx * vn * (invMb / invSum);
            b.vz -= nz * vn * (invMb / invSum);
        }
        return true;
    }
    if (a.hitCooldowns) a.hitCooldowns.set(b.id, now + 0.14);
    if (b.hitCooldowns) b.hitCooldowns.set(a.id, now + 0.14);

    // Relative closing speed along collision normal
    const rvx = b.vx - a.vx;
    const rvz = b.vz - a.vz;
    const vn = rvx * nx + rvz * nz;
    const relSpd = Math.hypot(rvx, rvz);
    if (vn >= -0.4 && relSpd < 3.5) return true;

    const closingSpd = Math.max(-vn, relSpd * 0.45);
    const restitution = closingSpd > 14 ? 0.34 : 0.22;
    const j = (1 + restitution) * closingSpd / invSum;

    // Apply momentum impulse
    const dvAx = -nx * j * invMa;
    const dvAz = -nz * j * invMa;
    const dvBx = nx * j * invMb;
    const dvBz = nz * j * invMb;

    a.vx += dvAx; a.vz += dvAz;
    b.vx += dvBx; b.vz += dvBz;

    // Heavy-vs-light dramatic knockback when mass difference is large & speed is high (clamped so light vehicles don't fly off-map)
    const massRatioAB = (sa.mass || 1.5) / Math.max(0.3, sb.mass || 1.5);
    const massRatioBA = 1 / massRatioAB;
    if (massRatioAB >= 1.9 && closingSpd > 11) {
        const boost = clamp((closingSpd - 9) * 0.35 * Math.min(massRatioAB, 3.2), 2, 10);
        b.vx += nx * boost;
        b.vz += nz * boost;
        if (closingSpd > 14) {
            b.vy = Math.max(b.vy || 0, clamp(boost * 0.28, 1.2, 4.0));
            b.grounded = false;
        }
    } else if (massRatioBA >= 1.9 && closingSpd > 11) {
        const boost = clamp((closingSpd - 9) * 0.35 * Math.min(massRatioBA, 3.2), 2, 10);
        a.vx -= nx * boost;
        a.vz -= nz * boost;
        if (closingSpd > 14) {
            a.vy = Math.max(a.vy || 0, clamp(boost * 0.28, 1.2, 4.0));
            a.grounded = false;
        }
    }

    // Clamp max knockback speed so light vehicles (auto, motorbike) never vanish off-screen
    const clampVehSpd = (v) => {
        const spd = Math.hypot(v.vx, v.vz);
        if (spd > 34) {
            const s = 34 / spd;
            v.vx *= s;
            v.vz *= s;
        }
    };
    clampVehSpd(a);
    clampVehSpd(b);

    // Contact point & impact-angle angular spin (side/corner hits spin vehicles!)
    const midX = (a.x + b.x) * 0.5;
    const midZ = (a.z + b.z) * 0.5;
    const rax = midX - a.x, raz = midZ - a.z;
    const rbx = midX - b.x, rbz = midZ - b.z;
    const torqueA = rax * (-nz) - raz * (-nx);
    const torqueB = rbx * nz - rbz * nx;

    if (closingSpd > 4.5) {
        a.angVel = clamp((a.angVel || 0) + torqueA * j * invMa * 0.16, -9, 9);
        b.angVel = clamp((b.angVel || 0) + torqueB * j * invMb * 0.16, -9, 9);
    }

    // Controlled rollover & flip check (only at meaningful speed & scaled by CoM / durability)
    const applyRoll = (v, otherMass, sideSign) => {
        const sp = v.spec;
        const dur = sp.durability || 1.0;
        const com = sp.comHeight || 0.7;
        const mRatio = clamp(otherMass / Math.max(0.3, sp.mass || 1.5), 0.35, 5.0);
        const rollScore = (closingSpd * mRatio * com) / dur;
        if (rollScore > 22 && closingSpd > 13.5) {
            const flipStrength = clamp((rollScore - 20) * 0.26, 2.8, 8.5);
            v.rollVel = (v.rollVel || 0) + (sideSign >= 0 ? 1 : -1) * flipStrength;
            v.vy = Math.max(v.vy || 0, clamp(flipStrength * 0.36, 1.6, 4.2));
            v.grounded = false;
        }
    };
    if (closingSpd > 11.5) {
        const sideA = Math.cos(a.yaw) * (-nx) - Math.sin(a.yaw) * (-nz);
        const sideB = Math.cos(b.yaw) * nx - Math.sin(b.yaw) * nz;
        applyRoll(a, sb.mass || 1.5, sideA);
        applyRoll(b, sa.mass || 1.5, sideB);
    }

    // Energy-based vehicle damage & stun (capped per hit so light vehicles don't instantly wreck)
    if (closingSpd > 5.0) {
        const dmgBase = (closingSpd - 4.0) * 0.9;
        const maxSingleA = Math.max(18, Math.round((a.maxHp || 100) * 0.45));
        const maxSingleB = Math.max(18, Math.round((b.maxHp || 100) * 0.45));
        const dmgA = Math.round(clamp((dmgBase * (sb.mass || 1.5)) / ((sa.mass || 1.5) * (sa.durability || 1.0)), 1, maxSingleA));
        const dmgB = Math.round(clamp((dmgBase * (sa.mass || 1.5)) / ((sb.mass || 1.5) * (sb.durability || 1.0)), 1, maxSingleB));
        a.hp = Math.max(0, a.hp - dmgA);
        b.hp = Math.max(0, b.hp - dmgB);

        a.vibTimer = Math.max(a.vibTimer || 0, clamp(closingSpd * 0.018, 0.12, 0.4));
        a.vibAmp = Math.max(a.vibAmp || 0, clamp(closingSpd * 0.005, 0.03, 0.12));
        b.vibTimer = Math.max(b.vibTimer || 0, clamp(closingSpd * 0.018, 0.12, 0.4));
        b.vibAmp = Math.max(b.vibAmp || 0, clamp(closingSpd * 0.005, 0.03, 0.12));

        if (a.kind === 'tipper' && (a.sandLoad || 0) > 0 && closingSpd > 6.5) {
            spillSandCargo(a, clamp(closingSpd * 0.7, 6, 18), true);
        }
        if (b.kind === 'tipper' && (b.sandLoad || 0) > 0 && closingSpd > 6.5) {
            spillSandCargo(b, clamp(closingSpd * 0.7, 6, 18), true);
        }

        // Nose-dive / rear-lift pitch kick along vehicle forward axis
        const pitchKickA = (Math.sin(a.yaw) * (-nx) + Math.cos(a.yaw) * (-nz)) * clamp(closingSpd * 0.016, 0.05, 0.28);
        const pitchKickB = (Math.sin(b.yaw) * nx + Math.cos(b.yaw) * nz) * clamp(closingSpd * 0.016, 0.05, 0.28);
        a.pitchKick = clamp((a.pitchKick || 0) + pitchKickA, -0.35, 0.35);
        b.pitchKick = clamp((b.pitchKick || 0) + pitchKickB, -0.35, 0.35);

        if (a !== state.player.vehicle) {
            a.stunTimer = Math.max(a.stunTimer || 0, clamp(closingSpd * 0.09 * (sb.mass / sa.mass), 0.45, 2.8));
            a.scaredTimer = 3.5;
        }
        if (b !== state.player.vehicle) {
            b.stunTimer = Math.max(b.stunTimer || 0, clamp(closingSpd * 0.09 * (sa.mass / sb.mass), 0.45, 2.8));
            b.scaredTimer = 3.5;
        }

        // Disable wrecked NPC vehicles cleanly
        if (b !== state.player.vehicle && b.hp <= 0 && !b.dead) {
            b.dead = true;
            b.driver = null;
            spawnBurst(b.x, b.y + 1.2, b.z, '#475569', 14, 9, 0.7);
            if (b.isSandRival && a === state.player.vehicle) {
                a.mafiasEliminated = (a.mafiasEliminated || 0) + 1;
                spawnComicPopup(b.x, 3.2, b.z, '🔥 MAFIA WRECKED!', '#ef4444');
            }
        }
        if (a !== state.player.vehicle && a.hp <= 0 && !a.dead) {
            a.dead = true;
            a.driver = null;
            spawnBurst(a.x, a.y + 1.2, a.z, '#475569', 14, 9, 0.7);
        }
    }

    // Visual & audio crash effects (only when near player)
    if (isPlayerInvolved && closingSpd > 5.5) {
        const heavyCrash = closingSpd > 16 || massRatioAB >= 2.2 || massRatioBA >= 2.2;
        sfx.crash(heavyCrash);
        state.shake = Math.max(state.shake, clamp(closingSpd * 0.024, 0.14, 0.65));

        // Sparks for metal-to-metal impact
        spawnBurst(midX, Math.max(a.y, b.y) + 0.95, midZ, '#fde047', heavyCrash ? 12 : 6, clamp(closingSpd * 0.55, 5, 14), 0.32);
        if (heavyCrash) {
            spawnBurst(midX, Math.max(a.y, b.y) + 1.05, midZ, '#fb923c', 6, 10, 0.38);
            spawnBurst(midX, Math.max(a.y, b.y) + 0.7, midZ, '#94a3b8', 10, 7, 0.52);
        } else if (closingSpd > 10) {
            spawnBurst(midX, Math.max(a.y, b.y) + 0.7, midZ, '#cbd5e1', 5, 6, 0.4);
        }

        if (isPaperLeakActive() && closingSpd > 6.5) {
            const isMajor = closingSpd > 15 || heavyCrash;
            reportMediaIncident(
                isMajor ? 'MAJOR_COLLISION' : 'MINOR_COLLISION',
                midX, midZ,
                isMajor ? MEDIA_INCIDENT_WEIGHTS.MAJOR_COLLISION : MEDIA_INCIDENT_WEIGHTS.MINOR_COLLISION,
                isMajor ? 'Major public traffic crash caught by witnesses!' : 'Traffic collision spotted during paper delivery!'
            );
        } else if (!isPaperLeakActive()) {
            const other = a === state.player.vehicle ? b : a;
            if (other && !other.isSandRival && closingSpd > 8) {
                addHeat(other.isPolicePatrol ? 10 : 3);
            }
        }
    }
    return true;
}

export function stepVehicleImpactMotion(v, dt, isPlayer = false) {
    // Angular spin decay
    if (Math.abs(v.angVel || 0) > 0.02) {
        v.yaw = normAngle(v.yaw + v.angVel * dt);
        v.angVel *= Math.exp(-3.4 * dt);
    } else {
        v.angVel = 0;
    }

    // Controlled rollover & natural settling
    if (Math.abs(v.rollVel || 0) > 0.05 || Math.abs(v.rollAngle || 0) > 0.02) {
        v.rollAngle = clamp((v.rollAngle || 0) + (v.rollVel || 0) * dt, -Math.PI, Math.PI);
        v.rollVel = (v.rollVel || 0) * Math.exp(-3.2 * dt);

        if (v.grounded && Math.abs(v.rollVel) < 1.5) {
            const a = Math.abs(v.rollAngle);
            const isLightTwoThree = v.kind === 'bike' || v.kind === 'cycle' || v.kind === 'scooter' || v.kind === 'auto';
            if (a < 0.72) {
                v.rollAngle *= Math.exp(-6.5 * dt);
                v.rolledOver = false;
            } else if (a < 2.25 || isLightTwoThree) {
                const target = Math.sign(v.rollAngle) * (Math.PI * 0.46);
                v.rollAngle += (target - v.rollAngle) * Math.min(1, dt * 7);
                v.rolledOver = true;
            } else {
                const target = Math.sign(v.rollAngle) * Math.PI;
                v.rollAngle += (target - v.rollAngle) * Math.min(1, dt * 7);
                v.rolledOver = true;
            }
        }
    } else {
        v.rollVel = 0;
        v.rollAngle = 0;
        v.rolledOver = false;
    }

    // Auto-recover flipped vehicle after settling (player faster, NPCs after 3.2s if alive)
    if (v.rolledOver && (isPlayer || !v.dead)) {
        v.rollResetTimer = (v.rollResetTimer || 0) + dt;
        const limit = isPlayer ? 1.8 : 3.2;
        if (v.rollResetTimer > limit) {
            v.rollAngle = 0;
            v.rollVel = 0;
            v.rolledOver = false;
            v.rollResetTimer = 0;
            v.vy = 1.8;
            if (isPlayer) spawnBurst(v.x, v.y + 0.5, v.z, '#e2e8f0', 8, 5, 0.4);
        }
    } else {
        v.rollResetTimer = 0;
    }

    // Body vibration & pitch kick decay
    if (v.vibTimer > 0) {
        v.vibTimer = Math.max(0, v.vibTimer - dt);
    } else {
        v.vibAmp = 0;
    }
    if (Math.abs(v.pitchKick || 0) > 0.005) {
        v.pitchKick *= Math.exp(-6.5 * dt);
    } else {
        v.pitchKick = 0;
    }
}

