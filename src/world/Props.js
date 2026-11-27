import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { rand } from '../utils/Math.js';
import { makeSignSprite } from '../utils/Textures.js';
import { createHumanRig } from '../entities/HumanRig.js';
import { engine, state } from '../core/State.js';

export function spawnExplodingBarrel(parent, x, z) {
    const { geos, mats } = engine;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const m = new THREE.Mesh(geos.barrel, mats.barrel);
    m.position.y = 0.85; m.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.3, 10), mats.hazard);
    band.position.y = 0.85;
    g.add(m, band);
    parent.add(g);
    state.explodingBarrels.push({
        mesh: g, x, y: 0, z, hp: 20, exploded: false
    });
}

export function spawnBarricade(parent, x, z, rot) {
    const { geos, mats } = engine;
    const g = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.15, 0.42), mats.hazard);
    board.position.y = 0.85; board.castShadow = true;
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.25, 1.0), mats.wood);
    l1.position.set(-2.1, 0.62, 0);
    const l2 = l1.clone(); l2.position.x = 2.1;
    const cone = new THREE.Mesh(geos.cone, mats.cone);
    cone.position.set(3.0, 0.48, 0);
    g.add(board, l1, l2, cone);
    g.position.set(x, 0, z); g.rotation.y = rot;
    parent.add(g);
    const b = { mesh: g, homeX: x, homeZ: z, x, y: 0, z, rot, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, knocked: false, friendlyTimer: 0 };
    state.barricades.push(b);
    return b;
}

export function createRallyGroup(colorHex) {
    const { mats } = engine;
    const group = new THREE.Group();
    const aura = new THREE.Mesh(
        new THREE.RingGeometry(10.0, 11.2, 30),
        new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    aura.rotation.x = -Math.PI / 2; aura.position.y = 0.14;
    group.add(aura);

    const tempo = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 4.0), new THREE.MeshStandardMaterial({ color: colorHex }));
    tempo.position.set(0, 1.1, 5.2); tempo.castShadow = true;
    const spk = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.0, 8), mats.concrete);
    spk.rotation.x = Math.PI / 2; spk.position.set(0, 2.3, 6.2);
    group.add(tempo, spk);

    const marchers = [];
    for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const rad = rand(2.8, 8.6);
        const rig = createHumanRig({ shirt: i % 2 === 0 ? colorHex : '#ffffff', pants: '#1e293b', scale: 0.92 });
        rig.root.position.set(Math.cos(ang) * rad, 0, Math.sin(ang) * rad - 1.0);
        if (i % 2 === 0) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 5), mats.wood);
            pole.position.set(0.5, 2.2, 0);
            const fl = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.52, 0.06), new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.25 }));
            fl.position.set(0.92, 3.1, 0);
            rig.root.add(pole, fl);
        }
        group.add(rig.root);
        marchers.push({ rig, phase: rand(0, 6.28) });
    }
    const sign = makeSignSprite('🚩 RALLY (HIDE HERE)', colorHex, '#ffffff');
    sign.position.set(0, 5.2, 0);
    group.add(sign);
    return { group, marchers };
}

