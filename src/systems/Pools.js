import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { clamp } from '../utils/Math.js';
import {
    engine, state,
    _particleMatCache, _particlePool, _bulletPool, _cashNotePool, shockwaves
} from '../core/State.js';

const _flyingParts = [];
const _tmpPartPos = new THREE.Vector3();
const _tmpPartQuat = new THREE.Quaternion();

export function acquireParticleMesh(color) {
    let mat = _particleMatCache.get(color);
    if (!mat) {
        mat = new THREE.MeshBasicMaterial({ color });
        _particleMatCache.set(color, mat);
    }
    let m = _particlePool.pop();
    if (!m) {
        m = new THREE.Mesh(engine.geos.particle, mat);
        engine.scene.add(m);
    } else {
        m.material = mat;
        m.visible = true;
    }
    return m;
}

export function acquireBulletMesh() {
    let m = _bulletPool.pop();
    if (!m) {
        m = new THREE.Mesh(engine.geos.bullet, engine.mats.bullet);
        engine.scene.add(m);
    } else {
        m.visible = true;
    }
    return m;
}

export function acquireCashNoteMesh() {
    let m = _cashNotePool.pop();
    if (!m) {
        m = new THREE.Mesh(engine.geos.note, engine.mats.cash);
        engine.scene.add(m);
    } else {
        m.visible = true;
    }
    return m;
}

export function spawnBurst(x, y, z, color, count = 10, spd = 9, life = 0.55) {
    for (let i = 0; i < count; i++) {
        if (state.particles.length > 140) {
            const old = state.particles.shift();
            old.mesh.visible = false;
            _particlePool.push(old.mesh);
        }
        const m = acquireParticleMesh(color);
        m.position.set(x, y, z);
        const a = Math.random() * Math.PI * 2;
        const sp = spd * (0.3 + Math.random() * 0.7);
        state.particles.push({
            mesh: m,
            vx: Math.cos(a) * sp,
            vy: 2.5 + Math.random() * sp * 0.7,
            vz: Math.sin(a) * sp,
            life,
            maxLife: life
        });
    }
}

export function spawnVehicleEffectParticle(x, y, z, kind) {
    // Strictly cap ambient fire/smoke so combat bursts always have headroom
    if (state.particles.length >= 100) return;
    const isFlame = kind === 'flame';
    const color = isFlame
        ? (Math.random() < 0.5 ? '#f97316' : '#facc15')
        : (kind === 'darkSmoke' ? '#1e293b' : '#64748b');
    const m = acquireParticleMesh(color);
    m.position.set(x, y, z);
    const life = isFlame ? 0.42 : 0.85;
    state.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * (isFlame ? 1.5 : 1.0),
        vy: isFlame ? (2.8 + Math.random() * 2.6) : (1.5 + Math.random() * 1.3),
        vz: (Math.random() - 0.5) * (isFlame ? 1.5 : 1.0),
        gravity: isFlame ? -1.6 : -0.6,
        baseScale: isFlame ? 1.65 : 1.25,
        life,
        maxLife: life
    });
}

export function spawnExplodingVehicleParts(v, maxParts = 10) {
    if (!v || !v.body || !v.body.children.length) return;
    v.root.updateMatrixWorld(true);

    // Collect separable children (wheels, bumpers, grille, mirrors, hull/cab, etc.)
    const candidates = [...v.body.children];
    const step = candidates.length > maxParts ? Math.ceil(candidates.length / maxParts) : 1;
    let spawned = 0;

    for (let idx = 0; idx < candidates.length && spawned < maxParts; idx += step) {
        const part = candidates[idx];
        if (!part) continue;

        if (_flyingParts.length >= 28) {
            const old = _flyingParts.shift();
            engine.scene.remove(old.mesh);
        }

        part.getWorldPosition(_tmpPartPos);
        part.getWorldQuaternion(_tmpPartQuat);
        engine.scene.add(part);
        part.position.copy(_tmpPartPos);
        part.quaternion.copy(_tmpPartQuat);

        // Varied radial scatter away from vehicle center
        const dx = _tmpPartPos.x - v.x;
        const dz = _tmpPartPos.z - v.z;
        const baseAng = (Math.abs(dx) + Math.abs(dz) > 0.1)
            ? Math.atan2(dz, dx) + (Math.random() - 0.5) * 0.9
            : Math.random() * Math.PI * 2;
        const spd = 7 + Math.random() * 11;
        _flyingParts.push({
            mesh: part,
            vx: Math.cos(baseAng) * spd,
            vy: 6.5 + Math.random() * 8.5,
            vz: Math.sin(baseAng) * spd,
            rx: (Math.random() - 0.5) * 11,
            ry: (Math.random() - 0.5) * 11,
            rz: (Math.random() - 0.5) * 9,
            life: 1.65 + Math.random() * 0.45,
            maxLife: 2.1
        });
        spawned++;
    }

    // Hide remaining intact body & contact shadow so vehicle no longer appears intact
    v.body.visible = false;
    for (const c of v.root.children) {
        if (c !== v.body) c.visible = false;
    }
}

export function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
        const pt = state.particles[i];
        const grav = pt.gravity !== undefined ? pt.gravity : 18;
        pt.vy -= grav * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y = Math.max(0.15, pt.mesh.position.y + pt.vy * dt);
        pt.mesh.position.z += pt.vz * dt;
        pt.mesh.rotation.x += 5 * dt;
        pt.mesh.rotation.y += 5 * dt;
        pt.life -= dt;
        pt.mesh.scale.setScalar(clamp(pt.life / pt.maxLife, 0.01, 1) * (pt.baseScale || 1));
        if (pt.isShell && pt.mesh.position.y <= 0.16) {
            pt.vy = Math.abs(pt.vy) > 1.2 ? -pt.vy * 0.45 : 0;
            pt.vx *= 0.65;
            pt.vz *= 0.65;
        }
        if (pt.life <= 0) {
            pt.mesh.visible = false;
            _particlePool.push(pt.mesh);
            state.particles.splice(i, 1);
        }
    }
    for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.age += dt;
        const t = clamp(sw.age / sw.maxAge, 0, 1);
        sw.mesh.scale.setScalar(1 + t * sw.maxRadius);
        sw.mesh.material.opacity = 0.75 * (1 - t);
        if (sw.age >= sw.maxAge) {
            engine.scene.remove(sw.mesh);
            shockwaves.splice(i, 1);
        }
    }
    for (let i = _flyingParts.length - 1; i >= 0; i--) {
        const fp = _flyingParts[i];
        fp.vy -= 26 * dt;
        fp.mesh.position.x += fp.vx * dt;
        fp.mesh.position.y += fp.vy * dt;
        fp.mesh.position.z += fp.vz * dt;
        fp.mesh.rotation.x += fp.rx * dt;
        fp.mesh.rotation.y += fp.ry * dt;
        fp.mesh.rotation.z += (fp.rz || 0) * dt;
        if (fp.mesh.position.y <= 0.25) {
            fp.mesh.position.y = 0.25;
            fp.vy = Math.abs(fp.vy) > 2.2 ? -fp.vy * 0.35 : 0;
            fp.vx *= 0.7;
            fp.vz *= 0.7;
        }
        fp.life -= dt;
        if (fp.life < 0.3) {
            fp.mesh.scale.setScalar(clamp(fp.life / 0.3, 0.01, 1));
        }
        if (fp.life <= 0) {
            engine.scene.remove(fp.mesh);
            _flyingParts.splice(i, 1);
        }
    }
}

