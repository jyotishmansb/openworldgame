import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { clamp } from '../utils/Math.js';
import {
    engine, state,
    _particleMatCache, _particlePool, _bulletPool, _cashNotePool, shockwaves
} from '../core/State.js';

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

export function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
        const pt = state.particles[i];
        pt.vy -= 18 * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y = Math.max(0.15, pt.mesh.position.y + pt.vy * dt);
        pt.mesh.position.z += pt.vz * dt;
        pt.mesh.rotation.x += 5 * dt;
        pt.mesh.rotation.y += 5 * dt;
        pt.life -= dt;
        pt.mesh.scale.setScalar(clamp(pt.life / pt.maxLife, 0.01, 1));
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
}

