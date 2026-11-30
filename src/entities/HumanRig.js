import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { pick } from '../utils/Math.js';
import { engine } from '../core/State.js';

const _rigMatCache = new Map();
function getRigMat(color, roughness = 0.7) {
    const key = `${color}_${roughness}`;
    let m = _rigMatCache.get(key);
    if (!m) {
        m = new THREE.MeshStandardMaterial({ color, roughness });
        _rigMatCache.set(key, m);
    }
    return m;
}

export function createHumanRig(opts = {}) {
    const { mats } = engine;
    const {
        shirt = '#ffffff',
        pants = '#1e293b',
        scarf = null,
        vest = null,
        glasses = false,
        hat = null,
        headband = null,
        lathi = false,
        mustache = false,
        goldChain = false,
        tie = null,
        shoes = 'black',
        gender = 'male',
        isPlayer = false,
        role = 'ped',
        skinColor = null,
        scale = 1.0
    } = opts;

    const root = new THREE.Group();
    root.scale.setScalar(scale);

    // Natural Indian skin tones (shared cached materials to reduce WebGL shader/material overhead)
    const skinTone = skinColor || (isPlayer ? '#c68642' : pick(['#e0a96d', '#c68642', '#8d5524', '#f1c27d', '#704123']));
    const skinMat = getRigMat(skinTone, 0.72);
    const shirtMat = getRigMat(shirt, 0.65);
    const pantsMat = getRigMat(pants, 0.75);
    const shoeMat = getRigMat(shoes === 'brown' ? '#451a03' : (shoes === 'white' ? '#f8fafc' : '#090d16'), 0.45);
    const hairMat = getRigMat(opts.hairColor || '#111827', 0.85);

    // ================= ARTICULATED PELVIS, LEGS, KNEES & ANKLES =================
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.85, 0);

    // Hip Pivot (-0.2, 0, 0 relative to pelvis -> world y = 0.85)
    const legL = new THREE.Group(); legL.position.set(-0.20, 0, 0);

    // Thigh (Upper Leg) - Anatomical rounded quadriceps taper
    const thighL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.52, 12), pantsMat);
    thighL.position.y = -0.26; thighL.castShadow = isPlayer;

    // Knee Joint Pivot (0, -0.52, 0)
    const kneePivotL = new THREE.Group();
    kneePivotL.position.set(0, -0.52, 0);

    const kneeL = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 6), pantsMat);
    kneeL.scale.set(0.96, 0.9, 1.05);

    // Shin / Calf (Lower Leg) - Anatomical calf taper
    const calfL = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.10, 0.46, 12), pantsMat);
    calfL.position.y = -0.22; calfL.castShadow = isPlayer;

    // Natural Curved Footwear (Ankle Pivot at -0.44 below knee)
    const footGroupL = new THREE.Group();
    footGroupL.position.set(0, -0.44, 0);
    const soleL = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.08, 10), shoeMat);
    soleL.scale.set(0.95, 1.0, 1.55); soleL.position.set(0, -0.04, 0.06); soleL.castShadow = isPlayer;
    const toeL = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), shoeMat);
    toeL.scale.set(0.96, 0.72, 1.25); toeL.position.set(0, -0.01, 0.13); toeL.castShadow = isPlayer;
    const heelL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 12), shoeMat);
    heelL.position.set(0, 0.02, -0.04);
    footGroupL.add(soleL, toeL, heelL);

    kneePivotL.add(kneeL, calfL, footGroupL);
    legL.add(thighL, kneePivotL);

    // Right Leg (mirrored)
    const legR = new THREE.Group(); legR.position.set(0.20, 0, 0);
    const thighR = thighL.clone();
    const kneePivotR = new THREE.Group();
    kneePivotR.position.set(0, -0.52, 0);
    const kneeR = kneeL.clone();
    const calfR = calfL.clone();
    const footGroupR = new THREE.Group();
    footGroupR.position.set(0, -0.44, 0);
    footGroupR.add(soleL.clone(), toeL.clone(), heelL.clone());
    kneePivotR.add(kneeR, calfR, footGroupR);
    legR.add(thighR, kneePivotR);

    // ================= ARTICULATED SPINE & SHOULDERS =================
    const spine = new THREE.Group();
    spine.position.set(0, 0.05, 0); // World y = 0.90

    // Torso must remain a THREE.Mesh so torso.material = hitFlash works seamlessly!
    // Oval anatomical chest sits inside spine at y = 0.44 (world y = 1.34)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.92, 16), shirtMat);
    torso.position.y = 0.44;
    torso.scale.set(1.20, 1.0, 0.65); // Oval anatomical scaling
    torso.castShadow = true;

    // Rounded Deltoid Shoulders (seamlessly blends chest to arms)
    [-0.34, 0.34].forEach(sx => {
        const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), shirtMat);
        shoulder.scale.set(0.9, 0.8, 1.1);
        shoulder.position.set(sx, 0.40, 0);
        shoulder.castShadow = true;
        torso.add(shoulder);
    });

    // Mandarin / Nehru Collar (smooth curved neckband)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.14, 16), shirtMat);
    collar.position.set(0, 0.50, 0);
    collar.scale.set(1.05, 1.0, 0.95);
    torso.add(collar);

    // Waist Belt & Buckle
    const beltMat = new THREE.MeshStandardMaterial({ color: role === 'cop' ? '#3e2723' : '#0f172a', roughness: 0.6 });
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.12, 16), beltMat);
    belt.position.y = -0.38;
    belt.scale.set(1.02, 1.0, 1.02);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.34), mats.gold);
    buckle.position.set(0, -0.38, 0.16);
    torso.add(belt, buckle);

    // Nehru Waistcoat (Modi Vest) for Player & VIP Politicians
    const activeVest = vest || (isPlayer ? '#1e3a8a' : null);
    if (activeVest) {
        const vestMat = new THREE.MeshStandardMaterial({ color: activeVest, roughness: 0.6 });
        const vestBody = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.29, 0.84, 16), vestMat);
        vestBody.position.y = 0.02; vestBody.scale.set(1.04, 1.0, 1.06); vestBody.castShadow = true;

        for (let by = -0.24; by <= 0.24; by += 0.15) {
            const btn = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), mats.gold);
            btn.position.set(0, by, 0.29);
            vestBody.add(btn);
        }

        const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), mats.gold);
        pen.rotation.z = -0.15;
        pen.position.set(-0.16, 0.18, 0.28);
        vestBody.add(pen);

        torso.add(vestBody);
    } else if (role === 'cop') {
        const khakiEp = new THREE.MeshStandardMaterial({ color: '#855b28', roughness: 0.7 });
        [-0.30, 0.30].forEach(ex => {
            const ep = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.22), khakiEp);
            ep.position.set(ex, 0.44, 0);
            torso.add(ep);
        });

        const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 6), mats.gold);
        badge.rotation.x = Math.PI / 2;
        badge.position.set(-0.16, 0.22, 0.27);
        const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.03), mats.blueGlow);
        ribB.position.set(0.16, 0.24, 0.27);
        const ribR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.03), mats.redGlow);
        ribR.position.set(0.16, 0.18, 0.27);
        const holster = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.28, 8), beltMat);
        holster.scale.set(0.8, 1.0, 1.2);
        holster.position.set(0.33, -0.38, 0.08);
        torso.add(badge, ribB, ribR, holster);
    } else if (tie) {
        const tieMat = new THREE.MeshStandardMaterial({ color: tie, roughness: 0.6 });
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), tieMat);
        knot.scale.set(1.0, 0.8, 0.7);
        knot.position.set(0, 0.42, 0.27);
        const tieLength = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.58, 8), tieMat);
        tieLength.scale.set(1.0, 1.0, 0.35);
        tieLength.position.set(0, 0.12, 0.28);
        torso.add(knot, tieLength);
    } else if (goldChain || (role === 'goon' && Math.random() > 0.3)) {
        const chain = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.024, 8, 16), mats.gold);
        chain.position.set(0, 0.36, 0.14);
        chain.rotation.x = 0.5;
        torso.add(chain);
    }

    // Political Scarf / Angavastram with Gold Embroidered Tassels
    if (scarf) {
        const scMat = new THREE.MeshStandardMaterial({ color: scarf, roughness: 0.65 });
        const scRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 16), scMat);
        scRing.rotation.x = Math.PI / 2;
        scRing.position.set(0, 0.45, 0);
        const stoleL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.76, 8), scMat);
        stoleL.scale.set(1.0, 1.0, 0.4);
        stoleL.position.set(-0.18, 0.04, 0.28);
        const trimL = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.08, 8), mats.gold);
        trimL.scale.set(1.0, 1.0, 0.42);
        trimL.position.set(-0.18, -0.32, 0.28);

        const stoleR = stoleL.clone(); stoleR.position.x = 0.18;
        const trimR = trimL.clone(); trimR.position.x = 0.18;
        torso.add(scRing, stoleL, trimL, stoleR, trimR);
    }

    // ================= NATURAL HEAD & FACIAL SCULPT =================
    const head = new THREE.Group();
    head.position.set(0, 1.16, 0);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.24, 14), skinMat);
    neck.position.y = -0.20;
    head.add(neck);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), skinMat);
    cranium.scale.set(0.92, 1.06, 1.0);
    cranium.position.y = 0.04;
    cranium.castShadow = true;
    head.add(cranium);

    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.13, 0.22, 14), skinMat);
    jaw.position.set(0, -0.09, 0.04);
    jaw.scale.set(0.88, 1.0, 0.95);
    head.add(jaw);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.15, 8), skinMat);
    nose.rotation.x = -0.28;
    nose.position.set(0, -0.01, 0.24);
    head.add(nose);

    [-0.23, 0.23].forEach(ex => {
        const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.03, 10), skinMat);
        ear.rotation.z = Math.PI / 2;
        ear.rotation.y = ex > 0 ? 0.2 : -0.2;
        ear.position.set(ex, 0.03, 0.01);
        head.add(ear);
    });

    [-0.10, 0.10].forEach(ex => {
        const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), mats.chrome);
        eyeball.scale.set(1.0, 0.85, 0.5);
        eyeball.position.set(ex, 0.05, 0.22);

        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), hairMat);
        pupil.scale.set(1.0, 1.0, 0.5);
        pupil.position.set(ex, 0.05, 0.24);

        const brow = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.10, 8), hairMat);
        brow.rotation.z = ex > 0 ? 0.2 : -0.2;
        brow.rotation.y = Math.PI / 2;
        brow.position.set(ex, 0.11, 0.22);

        head.add(eyeball, pupil, brow);
    });

    const hasMustache = mustache || isPlayer || (role === 'cop') || (role === 'goon' && Math.random() > 0.4);
    if (hasMustache) {
        const mustMat = (opts.hairColor === '#ffffff' || opts.hairColor === '#94a3b8') ? new THREE.MeshStandardMaterial({ color: '#cbd5e1' }) : hairMat;
        [-0.07, 0.07].forEach(mx => {
            const stacheWing = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.014, 0.13, 8), mustMat);
            stacheWing.rotation.z = mx > 0 ? 1.25 : -1.25;
            stacheWing.position.set(mx, -0.09, 0.24);
            head.add(stacheWing);
        });
    }

    if (gender === 'female' || opts.hairStyle === 'bun') {
        const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), hairMat);
        hairCap.scale.set(0.96, 0.95, 1.04);
        hairCap.position.set(0, 0.08, -0.02);

        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), hairMat);
        bun.position.set(0, 0.08, -0.24);
        const gajra = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.038, 8, 16), mats.gold);
        gajra.position.set(0, 0.08, -0.23);
        head.add(hairCap, bun, gajra);
    } else {
        const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), hairMat);
        hairCap.scale.set(0.96, 0.94, 1.04);
        hairCap.position.set(0, 0.09, -0.02);

        [-0.22, 0.22].forEach(hx => {
            const sideburn = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.18, 8), hairMat);
            sideburn.position.set(hx, 0.06, 0.05);
            head.add(sideburn);
        });
        const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.26, 12), hairMat);
        hairBack.scale.set(0.9, 1.0, 0.6);
        hairBack.position.set(0, 0.04, -0.16);

        head.add(hairCap, hairBack);
    }

    if (glasses || isPlayer) {
        const frameMat = isPlayer ? mats.gold : mats.glass;
        [-0.10, 0.10].forEach(gx => {
            const rim = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 6, 14), frameMat);
            rim.position.set(gx, 0.05, 0.24);
            const lens = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), mats.glass);
            lens.scale.set(1.0, 0.9, 0.15);
            lens.position.set(gx, 0.05, 0.24);
            head.add(rim, lens);
        });
        const browBar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.26, 8), frameMat);
        browBar.rotation.z = Math.PI / 2;
        browBar.position.set(0, 0.11, 0.25);
        head.add(browBar);
    }

    if (hat === 'policeCap' || role === 'cop') {
        const capGroup = new THREE.Group();
        capGroup.position.set(0, 0.22, 0);

        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.16, 18), new THREE.MeshStandardMaterial({ color: '#c29b61', roughness: 0.6 }));
        crown.scale.set(0.94, 1.0, 1.08);
        crown.position.set(0, 0.09, 0.02);

        const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.32, 0.03, 16), mats.glass);
        visor.scale.set(0.94, 1.0, 1.1);
        visor.rotation.x = 0.38;
        visor.position.set(0, 0.03, 0.15);

        const bandBlue = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.035, 18), mats.blueGlow);
        bandBlue.scale.set(0.94, 1.0, 1.08); bandBlue.position.y = 0.02;
        const bandRed = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.035, 18), mats.redGlow);
        bandRed.scale.set(0.94, 1.0, 1.08); bandRed.position.y = 0.055;

        const crest = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mats.gold);
        crest.scale.set(0.7, 1.1, 0.3);
        crest.position.set(0, 0.10, 0.29);

        capGroup.add(crown, visor, bandBlue, bandRed, crest);
        head.add(capGroup);
    } else if (hat === 'gandhi') {
        const topi = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.18, 16), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }));
        topi.scale.set(0.74, 1.0, 1.35);
        topi.position.set(0, 0.28, 0);
        head.add(topi);
    } else if (headband) {
        const bandMat = new THREE.MeshStandardMaterial({ color: headband, roughness: 0.6 });
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 8, 18), bandMat);
        band.rotation.x = Math.PI / 2;
        band.position.set(0, 0.09, 0);
        const knot = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 6), bandMat);
        knot.rotation.x = 0.5;
        knot.position.set(0, 0.02, -0.28);
        head.add(band, knot);
    }

    // ================= ARTICULATED SHOULDERS, ARMS, ELBOWS & HANDS =================
    const shoulders = new THREE.Group();
    shoulders.position.set(0, 0.80, 0);

    const armL = new THREE.Group(); armL.position.set(-0.52, 0, 0);

    const upperArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.44, 14), shirtMat);
    upperArmL.position.y = -0.22; upperArmL.castShadow = true;

    const elbowPivotL = new THREE.Group();
    elbowPivotL.position.set(0, -0.44, 0);

    const elbowL = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), shirtMat);

    const forearmMat = (opts.fullSleeve === false) ? skinMat : shirtMat;
    const forearmL = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.078, 0.42, 14), forearmMat);
    forearmL.position.y = -0.21; forearmL.castShadow = true;

    const handGroupL = new THREE.Group();
    handGroupL.position.set(0, -0.42, 0);

    const palmL = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), skinMat);
    palmL.scale.set(0.85, 1.1, 0.6);
    const thumbL = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.10, 8), skinMat);
    thumbL.rotation.z = -0.55; thumbL.rotation.y = 0.3; thumbL.position.set(0.08, 0.01, 0.03);

    handGroupL.add(palmL, thumbL);
    elbowPivotL.add(elbowL, forearmL, handGroupL);

    if (isPlayer) {
        const watchBand = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.018, 8, 16), mats.gold);
        watchBand.rotation.x = Math.PI / 2;
        watchBand.position.y = -0.38;
        const watchFace = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 10), mats.gold);
        watchFace.position.set(0, -0.38, 0.08);
        elbowPivotL.add(watchBand, watchFace);
    } else if (role === 'goon') {
        const kada = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.018, 8, 16), mats.chrome);
        kada.rotation.x = Math.PI / 2;
        kada.position.y = -0.38;
        elbowPivotL.add(kada);
    }
    armL.add(upperArmL, elbowPivotL);

    const armR = new THREE.Group(); armR.position.set(0.52, 0, 0);
    const upperArmR = upperArmL.clone();
    const elbowPivotR = new THREE.Group();
    elbowPivotR.position.set(0, -0.44, 0);
    const elbowR = elbowL.clone();
    const forearmR = forearmL.clone();

    const handGroupR = new THREE.Group();
    handGroupR.position.set(0, -0.42, 0);
    const palmR = palmL.clone();
    const thumbR = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.10, 8), skinMat);
    thumbR.rotation.z = 0.55; thumbR.rotation.y = -0.3; thumbR.position.set(-0.08, 0.01, 0.03);
    handGroupR.add(palmR, thumbR);

    // ================= WEAPONS ATTACHED TO RIGHT HAND =================
    const lathiGroup = new THREE.Group();
    const lathiShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 1.95, 10), mats.bamboo);
    lathiShaft.rotation.x = Math.PI / 2; lathiShaft.castShadow = true;
    [-0.92, 0.92].forEach(lz => {
        const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.12, 10), mats.gold);
        ferrule.rotation.x = Math.PI / 2; ferrule.position.z = lz;
        lathiGroup.add(ferrule);
    });
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.45, 10), mats.leather);
    grip.rotation.x = Math.PI / 2;
    lathiGroup.add(lathiShaft, grip);
    lathiGroup.position.set(0, 0, 0.75);
    lathiGroup.visible = !!lathi;
    handGroupR.add(lathiGroup);

    const gunMesh = new THREE.Group();
    const gunSlide = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.46), mats.tire);
    gunSlide.position.set(0, 0.045, 0.22); gunSlide.castShadow = true;
    const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.50, 10), mats.chrome);
    gunBarrel.rotation.x = Math.PI / 2; gunBarrel.position.set(0, 0.045, 0.25);
    const gunFrame = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.055, 0.34), mats.chrome);
    gunFrame.position.set(0, -0.015, 0.16);
    const gunGrip = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.22, 0.095), mats.wood);
    gunGrip.position.set(0, -0.12, 0.03); gunGrip.rotation.x = 0.26;
    const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.010, 6, 12), mats.chrome);
    triggerGuard.position.set(0, -0.055, 0.13);
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.03), mats.chrome);
    frontSight.position.set(0, 0.095, 0.42);
    const gunMuzzle = new THREE.Object3D();
    gunMuzzle.position.set(0, 0.045, 0.52);
    gunMesh.add(gunSlide, gunBarrel, gunFrame, gunGrip, triggerGuard, frontSight, gunMuzzle);
    gunMesh.position.set(-0.01, -0.02, 0.09);
    gunMesh.visible = false;
    handGroupR.add(gunMesh);

    const bombMesh = new THREE.Group();
    const bottleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.32, 12), mats.glass);
    bottleBody.castShadow = true;
    const bottleNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.16, 12), mats.glass);
    bottleNeck.position.y = 0.22;
    const rag = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 8), mats.fire);
    rag.position.set(0, 0.35, 0); rag.rotation.z = 0.2;
    bombMesh.add(bottleBody, bottleNeck, rag);
    bombMesh.position.set(0, 0, 0.14);
    bombMesh.visible = false;
    handGroupR.add(bombMesh);

    elbowPivotR.add(elbowR, forearmR, handGroupR);
    armR.add(upperArmR, elbowPivotR);

    shoulders.add(armL, armR);
    spine.add(torso, head, shoulders);
    pelvis.add(legL, legR, spine);
    root.add(pelvis);

    return {
        root,
        pelvis,
        spine,
        shoulders,
        legL, legR,
        kneeL: kneePivotL, kneeR: kneePivotR,
        footL: footGroupL, footR: footGroupR,
        armL, armR,
        elbowL: elbowPivotL, elbowR: elbowPivotR,
        handL: handGroupL, handR: handGroupR,
        torso,
        head,
        lathiMesh: lathiGroup,
        gunMesh,
        gunMuzzle,
        bombMesh,
        shirtMat
    };
}

export function resetHumanRigPose(rig) {
    if (!rig) return;
    if (rig.pelvis) { rig.pelvis.position.set(0, 0.85, 0); rig.pelvis.rotation.set(0, 0, 0); }
    if (rig.spine) rig.spine.rotation.set(0, 0, 0);
    if (rig.shoulders) { rig.shoulders.position.set(0, 0.80, 0); rig.shoulders.rotation.set(0, 0, 0); }
    if (rig.torso) rig.torso.rotation.set(0, 0, 0);
    if (rig.head) rig.head.rotation.set(0, 0, 0);
    if (rig.legL) rig.legL.rotation.set(0, 0, 0);
    if (rig.legR) rig.legR.rotation.set(0, 0, 0);
    if (rig.kneeL) rig.kneeL.rotation.set(0, 0, 0);
    if (rig.kneeR) rig.kneeR.rotation.set(0, 0, 0);
    if (rig.footL) rig.footL.rotation.set(0, 0, 0);
    if (rig.footR) rig.footR.rotation.set(0, 0, 0);
    if (rig.armL) { rig.armL.position.set(-0.52, 0, 0); rig.armL.rotation.set(0, 0, 0); }
    if (rig.armR) { rig.armR.position.set(0.52, 0, 0); rig.armR.rotation.set(0, 0, 0); }
    if (rig.elbowL) rig.elbowL.rotation.set(0, 0, 0);
    if (rig.elbowR) rig.elbowR.rotation.set(0, 0, 0);
    if (rig.handL) rig.handL.rotation.set(0, 0, 0);
    if (rig.handR) rig.handR.rotation.set(0, 0, 0);
    if (rig.root) { rig.root.rotation.x = 0; rig.root.rotation.z = 0; }
}

export function createPlayerEntity(x, z) {
    const rig = createHumanRig({
        isPlayer: true,
        shirt: '#ffffff',
        pants: '#f8fafc',
        vest: '#1e3a8a',
        scarf: '#ff7a18',
        glasses: true,
        mustache: true,
        shoes: 'black',
        scale: 1.06
    });
    rig.root.position.set(x, 0, z);
    engine.scene.add(rig.root);

    return {
        rig,
        x, y: 0, z,
        vx: 0, vy: 0, vz: 0,
        yaw: Math.PI,
        hp: 150, maxHp: 150,
        weapon: 1,
        ammoGun: 84,
        magSize: 12,
        magAmmo: 12,
        reloadTimer: 0,
        reloadDuration: 0.9,
        ammoBomb: 15,
        shootCd: 0,
        bombCd: 0,
        gunAimTimer: 0,
        gunRecoil: 0,
        bombThrowAnim: null,
        bribeCd: 0,
        flareCd: 0,
        attackCd: 0,
        attackAnim: 0,
        attackType: 'punch_light_left',
        attackDuration: 0.22,
        comboCount: 0,
        comboTimer: 0,
        isBlocking: false,
        blockTimer: 0,
        parryTimer: 0,
        dodgeTimer: 0,
        counterReadyTimer: 0,
        comboFlip: -1,
        walkCycle: 0,
        locoBlend: 0,
        strideTilt: 0,
        turnLean: 0,
        combatStanceTimer: 0,
        strike: null,
        hitstopTimer: 0,
        handRecoilL: 0,
        handRecoilR: 0,
        bodyRecoilX: 0,
        bodyRecoilY: 0,
        guardRecoil: 0,
        bufferedAttack: null,
        bufferTimer: 0,
        invuln: 0,
        vehicle: null
    };
}

