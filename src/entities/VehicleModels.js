import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { pick } from '../utils/Math.js';
import { engine } from '../core/State.js';

export function createSculptedCarMesh(pts, width, mat) {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
        depth: width,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.08,
        bevelThickness: 0.08
    });
    geo.rotateY(-Math.PI / 2);
    geo.translate(width / 2, 0, 0);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

export function createVehicleVisual(kind, customColor = null) {
    const { geos, mats, truckBackTex } = engine;
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const wheels = [];
    let beaconA = null, beaconB = null, scoop = null, pedals = null, dumpBed = null, sandMound = null, pistonMesh = null;

    // Soft ground contact shadow under every vehicle
    const shadowW = (kind === 'bike' || kind === 'cycle' || kind === 'scooter') ? 1.1 : (kind === 'truck' || kind === 'tipper' || kind === 'bus' ? 3.5 : 2.65);
    const shadowL = (kind === 'bike' || kind === 'cycle' || kind === 'scooter') ? 2.2 : (kind === 'truck' || kind === 'tipper' || kind === 'bus' ? 8.2 : 5.1);
    const contactShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(shadowW, shadowL),
        new THREE.MeshBasicMaterial({ color: '#090d16', transparent: true, opacity: 0.34, depthWrite: false })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.04;
    root.add(contactShadow);

    function addWheel(x, y, z, type = 'normal') {
        const geo = type === 'big' ? geos.bigWheel : (type === 'thin' ? geos.thinWheel : (type === 'bike' ? geos.bikeWheel : geos.wheel));
        const w = new THREE.Mesh(geo, mats.tire);
        w.position.set(x, y, z);
        w.castShadow = true;
        if (type === 'thin') {
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 6), mats.chrome);
            hub.rotation.z = Math.PI / 2;
            w.add(hub);
        } else {
            const rimR = type === 'big' ? 0.44 : (type === 'bike' ? 0.24 : 0.28);
            const rimW = type === 'big' ? 0.61 : (type === 'bike' ? 0.25 : 0.41);
            const rim = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, rimW, 10), mats.chrome);
            rim.rotation.z = Math.PI / 2;
            w.add(rim);
        }
        body.add(w);
        wheels.push(w);
    }

    if (kind === 'suv') {
        const paint = new THREE.MeshStandardMaterial({ color: customColor || '#ffffff', roughness: 0.22, metalness: 0.24 });
        const hull = createSculptedCarMesh([
            [-2.4, 0.46], [2.4, 0.46], [2.45, 1.05], [1.45, 1.25], [0.75, 2.02], [-1.85, 2.02], [-2.35, 1.25]
        ], 2.24, paint);
        const glass = createSculptedCarMesh([
            [-1.78, 1.32], [0.72, 1.32], [1.35, 1.26], [0.68, 1.94], [-1.75, 1.94]
        ], 2.28, mats.glass);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.36, 0.12), mats.chrome);
        grille.position.set(0, 0.86, 2.48);
        const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.28, 0.24), mats.pole);
        bumperF.position.set(0, 0.56, 2.48);
        const bumperR = bumperF.clone(); bumperR.position.z = -2.44;
        const mirL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.2), paint);
        mirL.position.set(-1.24, 1.34, 0.85);
        const mirR = mirL.clone(); mirR.position.x = 1.24;
        const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.12), mats.headlight);
        hlL.position.set(-0.84, 0.92, 2.48);
        const hlR = hlL.clone(); hlR.position.x = 0.84;
        const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.1), mats.redGlow);
        tlL.position.set(-0.84, 0.95, -2.44);
        const tlR = tlL.clone(); tlR.position.x = 0.84;

        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 5), mats.pole);
        rod.position.set(-0.92, 1.55, 2.0);
        const fl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.52), new THREE.MeshStandardMaterial({ color: '#ff7a18', emissive: '#c2410c', emissiveIntensity: 0.3 }));
        fl.position.set(-0.92, 1.82, 1.76);
        beaconA = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.3, 10), mats.redGlow);
        beaconA.position.set(0, 2.22, 0.15);

        body.add(hull, glass, grille, bumperF, bumperR, mirL, mirR, hlL, hlR, tlL, tlR, rod, fl, beaconA);
        addWheel(-1.18, 0.52, 1.48); addWheel(1.18, 0.52, 1.48);
        addWheel(-1.18, 0.52, -1.48); addWheel(1.18, 0.52, -1.48);
    } else if (kind === 'bike') {
        const tankMat = new THREE.MeshStandardMaterial({ color: customColor || pick(['#dc2626', '#2563eb', '#16a34a', '#111827']), roughness: 0.24, metalness: 0.32 });
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 1.45), mats.pole);
        frame.position.set(0, 0.68, -0.05); frame.castShadow = true;
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.68, 10), tankMat);
        tank.rotation.x = Math.PI / 2 - 0.14;
        tank.position.set(0, 1.12, 0.35); tank.castShadow = true;
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.78), mats.leather);
        seat.position.set(0, 1.0, -0.35);
        const fenderR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.52), tankMat);
        fenderR.position.set(0, 0.86, -0.92); fenderR.rotation.x = -0.35;
        const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.05, 6), mats.chrome);
        forkL.position.set(-0.14, 0.92, 0.82); forkL.rotation.x = -0.38;
        const forkR = forkL.clone(); forkR.position.x = 0.14;
        const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.96, 6), mats.chrome);
        handlebar.rotation.z = Math.PI / 2; handlebar.position.set(0, 1.36, 0.66);
        const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.05, 8), mats.chrome);
        exhaust.rotation.x = Math.PI / 2 - 0.12; exhaust.position.set(0.28, 0.56, -0.45);
        const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.18, 8), mats.headlight);
        hl.rotation.x = Math.PI / 2; hl.position.set(0, 1.18, 0.96);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.1), mats.redGlow);
        tl.position.set(0, 0.92, -1.08);
        body.add(frame, tank, seat, fenderR, forkL, forkR, handlebar, exhaust, hl, tl);
        addWheel(0, 0.42, 0.95, 'bike');
        addWheel(0, 0.42, -0.9, 'bike');
    } else if (kind === 'cycle') {
        const frameMat = new THREE.MeshStandardMaterial({ color: customColor || pick(['#111827', '#15803d', '#b91c1c']), roughness: 0.45, metalness: 0.3 });
        const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.1, 6), frameMat);
        topTube.rotation.x = Math.PI / 2; topTube.position.set(0, 1.02, 0.04);
        const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.18, 6), frameMat);
        downTube.rotation.x = 0.85; downTube.position.set(0, 0.72, 0.12);
        const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.92, 6), frameMat);
        seatPost.position.set(0, 0.82, -0.32);
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.42), mats.tire);
        saddle.position.set(0, 1.26, -0.32);
        const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.95, 6), frameMat);
        fork.position.set(0, 0.86, 0.62); fork.rotation.x = -0.25;
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.84, 6), mats.chrome);
        bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.32, 0.54);
        const bell = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), mats.chrome);
        bell.position.set(0.22, 1.38, 0.54);
        const carrier = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.66), frameMat);
        carrier.position.set(0, 1.0, -0.82);

        pedals = new THREE.Group();
        pedals.position.set(0, 0.45, -0.15);
        const crank = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.06), mats.chrome);
        pedals.add(crank);

        body.add(topTube, downTube, seatPost, saddle, fork, bar, bell, carrier, pedals);
        addWheel(0, 0.48, 0.78, 'thin');
        addWheel(0, 0.48, -0.78, 'thin');
    } else if (kind === 'truck') {
        const cabMat = new THREE.MeshStandardMaterial({ color: customColor || pick(['#ea580c', '#dc2626', '#2563eb', '#16a34a']), roughness: 0.35, metalness: 0.18 });
        const cargoMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.75 });
        const backMat = new THREE.MeshStandardMaterial({ map: truckBackTex, roughness: 0.5 });

        const bed = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.44, 6.8), mats.pole);
        bed.position.set(0, 0.9, -0.2);
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.4, 0.32), mats.chrome);
        bumper.position.set(0, 0.78, 3.25);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.62, 2.25, 2.22), cabMat);
        cab.position.set(0, 2.1, 2.05); cab.castShadow = true;
        const visor = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.16, 0.52), mats.pole);
        visor.position.set(0, 3.06, 3.12); visor.rotation.x = 0.25;
        const mirL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.45, 0.18), mats.pole);
        mirL.position.set(-1.44, 2.35, 2.75);
        const mirR = mirL.clone(); mirR.position.x = 1.44;
        const win = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.82, 0.14), mats.glass);
        win.position.set(0, 2.45, 3.17);
        const crown = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.42, 0.72), mats.gold);
        crown.position.set(0, 3.42, 2.45);
        const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.12), mats.headlight);
        hlL.position.set(-0.9, 1.25, 3.18);
        const hlR = hlL.clone(); hlR.position.x = 0.9;
        const mudL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.08), mats.tire);
        mudL.position.set(-1.25, 0.55, -3.55);
        const mudR = mudL.clone(); mudR.position.x = 1.25;

        const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.75, 4.45), [
            cargoMat, cargoMat, mats.gold, cargoMat, cargoMat, backMat
        ]);
        cargo.position.set(0, 2.52, -1.35); cargo.castShadow = true; cargo.receiveShadow = true;

        body.add(bed, bumper, cab, visor, mirL, mirR, win, crown, hlL, hlR, mudL, mudR, cargo);
        addWheel(-1.42, 0.65, 2.1, 'big'); addWheel(1.42, 0.65, 2.1, 'big');
        addWheel(-1.42, 0.65, -1.9, 'big'); addWheel(1.42, 0.65, -1.9, 'big');
    } else if (kind === 'tipper') {
        const cabMat = new THREE.MeshStandardMaterial({ color: customColor || pick(['#eab308', '#ea580c', '#dc2626', '#0284c7']), roughness: 0.32, metalness: 0.2 });
        const bedMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72, metalness: 0.22 });
        const backMat = new THREE.MeshStandardMaterial({ map: truckBackTex, roughness: 0.5 });
        const sandMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.95 });

        const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.45, 7.2), mats.pole);
        chassis.position.set(0, 0.88, -0.2);
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.42, 0.35), mats.chrome);
        bumper.position.set(0, 0.78, 3.45);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.68, 2.25, 2.2), cabMat);
        cab.position.set(0, 2.12, 2.22); cab.castShadow = true;
        const visor = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.16, 0.52), mats.pole);
        visor.position.set(0, 3.08, 3.28); visor.rotation.x = 0.25;
        const mirL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, 0.18), mats.pole);
        mirL.position.set(-1.48, 2.38, 2.9);
        const mirR = mirL.clone(); mirR.position.x = 1.48;
        const win = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.82, 0.14), mats.glass);
        win.position.set(0, 2.45, 3.33);
        const crown = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.42, 0.75), mats.gold);
        crown.position.set(0, 3.42, 2.55);
        const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.12), mats.headlight);
        hlL.position.set(-0.92, 1.25, 3.34);
        const hlR = hlL.clone(); hlR.position.x = 0.92;
        const mudL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.08), mats.tire);
        mudL.position.set(-1.28, 0.55, -3.65);
        const mudR = mudL.clone(); mudR.position.x = 1.28;

        pistonMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.5, 8), mats.chrome);
        pistonMesh.position.set(0, 1.25, 0.4);
        pistonMesh.rotation.x = -0.25;

        dumpBed = new THREE.Group();
        dumpBed.position.set(0, 1.12, -2.45);

        const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.26, 4.7), bedMat);
        bedFloor.position.set(0, 0.13, 1.45); bedFloor.castShadow = true; bedFloor.receiveShadow = true;
        const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.55, 4.7), bedMat);
        wallL.position.set(-1.33, 0.92, 1.45); wallL.castShadow = true;
        const wallR = wallL.clone(); wallR.position.x = 1.33;
        const wallF = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.75, 0.2), bedMat);
        wallF.position.set(0, 1.02, 3.72); wallF.castShadow = true;
        const tailgate = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.55, 0.2), [
            bedMat, bedMat, mats.gold, bedMat, bedMat, backMat
        ]);
        tailgate.position.set(0, 0.92, -0.82); tailgate.castShadow = true;

        const moundGeo = new THREE.SphereGeometry(1.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
        sandMound = new THREE.Mesh(moundGeo, sandMat);
        sandMound.position.set(0, 0.25, 1.45);
        sandMound.scale.set(0.96, 0.05, 1.55);
        sandMound.visible = false;
        sandMound.castShadow = true;

        dumpBed.add(bedFloor, wallL, wallR, wallF, tailgate, sandMound);
        body.add(chassis, bumper, cab, visor, mirL, mirR, win, crown, hlL, hlR, mudL, mudR, pistonMesh, dumpBed);

        addWheel(-1.45, 0.65, 2.35, 'big'); addWheel(1.45, 0.65, 2.35, 'big');
        addWheel(-1.45, 0.65, -1.35, 'big'); addWheel(1.45, 0.65, -1.35, 'big');
        addWheel(-1.45, 0.65, -2.75, 'big'); addWheel(1.45, 0.65, -2.75, 'big');
    } else if (kind === 'auto') {
        const green = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.45 });
        const yellow = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });
        const lower = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.76, 3.1), green);
        lower.position.y = 0.76; lower.castShadow = true;
        const nose = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.92, 0.85), green);
        nose.position.set(0, 1.02, 1.5); nose.castShadow = true;
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 2.35), yellow);
        canopy.position.set(0, 2.15, -0.15); canopy.castShadow = true;
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.74, 1.0, 0.25), yellow);
        backWall.position.set(0, 1.6, -1.25);
        const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.05, 5), mats.pole);
        postL.position.set(-0.78, 1.62, 0.88);
        const postR = postL.clone(); postR.position.x = 0.78;
        const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 8), mats.headlight);
        hl.rotation.x = Math.PI / 2; hl.position.set(0, 0.9, 1.94);

        body.add(lower, nose, canopy, backWall, postL, postR, hl);
        addWheel(0, 0.42, 1.45, 'bike');
        addWheel(-0.9, 0.42, -1.0, 'bike');
        addWheel(0.9, 0.42, -1.0, 'bike');
    } else if (kind === 'jcb') {
        const yel = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.42, metalness: 0.14 });
        const iron = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65, metalness: 0.4 });
        const main = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.15, 4.6), yel);
        main.position.set(0, 1.18, -0.1); main.castShadow = true;
        const cabPost1 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.45, 0.15), iron);
        cabPost1.position.set(-0.95, 2.42, -1.6);
        const cabPost2 = cabPost1.clone(); cabPost2.position.x = 0.95;
        const cabPost3 = cabPost1.clone(); cabPost3.position.set(-0.95, 2.42, 0.2);
        const cabPost4 = cabPost1.clone(); cabPost4.position.set(0.95, 2.42, 0.2);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, 2.2), yel);
        roof.position.set(0, 3.22, -0.7); roof.castShadow = true;
        beaconA = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.34, 8), mats.amberGlow);
        beaconA.position.set(0, 3.48, -0.7);

        scoop = new THREE.Group();
        scoop.position.set(0, 1.15, 2.05);
        const armL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 1.9), yel);
        armL.position.set(-1.12, -0.1, 0.85); armL.rotation.x = 0.24;
        const armR = armL.clone(); armR.position.x = 1.12;
        const bucket = new THREE.Mesh(new THREE.BoxGeometry(3.25, 1.05, 1.05), iron);
        bucket.position.set(0, -0.4, 1.92); bucket.castShadow = true;
        scoop.add(armL, armR, bucket);

        body.add(main, cabPost1, cabPost2, cabPost3, cabPost4, roof, beaconA, scoop);
        addWheel(-1.42, 0.56, 1.42); addWheel(1.42, 0.56, 1.42);
        addWheel(-1.52, 0.84, -1.38, 'big'); addWheel(1.52, 0.84, -1.38, 'big');
    } else if (kind === 'police') {
        const white = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.25, metalness: 0.2 });
        const blue = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35 });
        const hull = createSculptedCarMesh([
            [-2.35, 0.46], [2.35, 0.46], [2.4, 1.02], [1.4, 1.22], [0.72, 1.98], [-1.8, 1.98], [-2.3, 1.22]
        ], 2.18, white);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.3, 4.72), blue);
        stripe.position.y = 0.94;
        const glass = createSculptedCarMesh([
            [-1.72, 1.28], [0.68, 1.28], [1.3, 1.23], [0.65, 1.9], [-1.68, 1.9]
        ], 2.22, mats.glass);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.34, 0.12), mats.chrome);
        grille.position.set(0, 0.86, 2.42);
        beaconA = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.3), mats.redGlow);
        beaconA.position.set(-0.42, 2.18, 0.15);
        beaconB = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.3), mats.blueGlow);
        beaconB.position.set(0.42, 2.18, 0.15);
        body.add(hull, stripe, glass, grille, beaconA, beaconB);
        addWheel(-1.16, 0.52, 1.45); addWheel(1.16, 0.52, 1.45);
        addWheel(-1.16, 0.52, -1.45); addWheel(1.16, 0.52, -1.45);
    } else if (kind === 'taxi') {
        const black = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.28, metalness: 0.25 });
        const yellow = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 });
        const hull = createSculptedCarMesh([
            [-2.2, 0.42], [2.2, 0.42], [2.25, 0.96], [1.3, 1.14], [0.65, 1.76], [-1.45, 1.76], [-2.1, 1.12]
        ], 2.02, black);
        const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 2.05), yellow);
        roofCap.position.set(0, 1.78, -0.4);
        const taxiSign = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.22, 0.28), mats.headlight);
        taxiSign.position.set(0, 1.97, -0.1);
        const glass = createSculptedCarMesh([
            [-1.38, 1.18], [0.6, 1.18], [1.22, 1.14], [0.58, 1.68], [-1.35, 1.68]
        ], 2.06, mats.glass);
        const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.1), mats.headlight);
        hlL.position.set(-0.72, 0.82, 2.26);
        const hlR = hlL.clone(); hlR.position.x = 0.72;
        const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.1), mats.redGlow);
        tlL.position.set(-0.72, 0.84, -2.2);
        const tlR = tlL.clone(); tlR.position.x = 0.72;
        body.add(hull, roofCap, taxiSign, glass, hlL, hlR, tlL, tlR);
        addWheel(-1.06, 0.48, 1.32); addWheel(1.06, 0.48, 1.32);
        addWheel(-1.06, 0.48, -1.32); addWheel(1.06, 0.48, -1.32);
    } else if (kind === 'ambassador') {
        const cream = new THREE.MeshStandardMaterial({ color: customColor || '#fef3c7', roughness: 0.28, metalness: 0.22 });
        const hull = createSculptedCarMesh([
            [-2.25, 0.44], [2.25, 0.44], [2.3, 1.0], [1.35, 1.24], [0.55, 1.88], [-1.35, 1.88], [-2.1, 1.22]
        ], 2.06, cream);
        const glass = createSculptedCarMesh([
            [-1.28, 1.28], [0.52, 1.28], [1.22, 1.24], [0.48, 1.8], [-1.25, 1.8]
        ], 2.1, mats.glass);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.12), mats.chrome);
        grille.position.set(0, 0.82, 2.32);
        const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.22, 0.2), mats.chrome);
        bumperF.position.set(0, 0.5, 2.32);
        const bumperR = bumperF.clone(); bumperR.position.z = -2.28;
        const hlL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 10), mats.headlight);
        hlL.rotation.x = Math.PI / 2; hlL.position.set(-0.76, 0.92, 2.32);
        const hlR = hlL.clone(); hlR.position.x = 0.76;
        const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.1), mats.redGlow);
        tlL.position.set(-0.78, 0.9, -2.26);
        const tlR = tlL.clone(); tlR.position.x = 0.78;
        body.add(hull, glass, grille, bumperF, bumperR, hlL, hlR, tlL, tlR);
        addWheel(-1.08, 0.48, 1.36); addWheel(1.08, 0.48, 1.36);
        addWheel(-1.08, 0.48, -1.36); addWheel(1.08, 0.48, -1.36);
    } else if (kind === 'sport') {
        const paint = new THREE.MeshStandardMaterial({ color: customColor || pick(['#ef4444', '#facc15', '#06b6d4', '#a855f7']), roughness: 0.16, metalness: 0.45 });
        const hull = createSculptedCarMesh([
            [-2.2, 0.36], [2.25, 0.36], [2.35, 0.76], [1.15, 0.98], [0.35, 1.44], [-1.35, 1.44], [-2.18, 0.96]
        ], 2.08, paint);
        const glass = createSculptedCarMesh([
            [-1.25, 1.0], [0.32, 1.0], [1.05, 0.98], [0.3, 1.38], [-1.22, 1.38]
        ], 2.12, mats.glass);
        const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.24), mats.pole);
        wingL.position.set(-0.78, 1.12, -2.02);
        const wingR = wingL.clone(); wingR.position.x = 0.78;
        const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.09, 0.42), mats.pole);
        spoiler.position.set(0, 1.28, -2.06); spoiler.rotation.x = 0.12;
        const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.1), mats.headlight);
        hlL.position.set(-0.74, 0.68, 2.34);
        const hlR = hlL.clone(); hlR.position.x = 0.74;
        const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.1), mats.redGlow);
        tlL.position.set(-0.74, 0.78, -2.22);
        const tlR = tlL.clone(); tlR.position.x = 0.74;
        body.add(hull, glass, wingL, wingR, spoiler, hlL, hlR, tlL, tlR);
        addWheel(-1.1, 0.46, 1.38); addWheel(1.1, 0.46, 1.38);
        addWheel(-1.1, 0.46, -1.38); addWheel(1.1, 0.46, -1.38);
    } else if (kind === 'scooter') {
        const scootMat = new THREE.MeshStandardMaterial({ color: customColor || pick(['#38bdf8', '#f472b6', '#facc15', '#f8fafc', '#22c55e']), roughness: 0.28, metalness: 0.25 });
        const floor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.92), mats.pole);
        floor.position.set(0, 0.42, 0.05);
        const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.46, 0.85), scootMat);
        rearBody.position.set(0, 0.7, -0.45); rearBody.castShadow = true;
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.72), mats.leather);
        seat.position.set(0, 0.98, -0.35);
        const apron = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.82, 0.22), scootMat);
        apron.position.set(0, 0.82, 0.56); apron.rotation.x = -0.22;
        const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 6), mats.chrome);
        handlebar.rotation.z = Math.PI / 2; handlebar.position.set(0, 1.28, 0.48);
        const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.14, 8), mats.headlight);
        hl.rotation.x = Math.PI / 2; hl.position.set(0, 1.24, 0.62);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), mats.redGlow);
        tl.position.set(0, 0.82, -0.9);
        body.add(floor, rearBody, seat, apron, handlebar, hl, tl);
        addWheel(0, 0.34, 0.65, 'bike');
        addWheel(0, 0.34, -0.68, 'bike');
    } else if (kind === 'bus') {
        const busRed = new THREE.MeshStandardMaterial({ color: customColor || '#dc2626', roughness: 0.42 });
        const busCream = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.45 });
        const lower = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.35, 8.2), busRed);
        lower.position.set(0, 1.22, 0); lower.castShadow = true; lower.receiveShadow = true;
        const upper = new THREE.Mesh(new THREE.BoxGeometry(2.82, 1.45, 8.1), busCream);
        upper.position.set(0, 2.6, 0); upper.castShadow = true;
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.22, 8.22), busRed);
        roof.position.set(0, 3.4, 0);
        const wind = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.05, 0.14), mats.glass);
        wind.position.set(0, 2.55, 4.08);
        const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 6.8), mats.glass);
        sideWinL.position.set(-1.42, 2.55, -0.1);
        const sideWinR = sideWinL.clone(); sideWinR.position.x = 1.42;
        const routeBoard = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.28, 0.14), mats.amberGlow);
        routeBoard.position.set(0, 3.22, 4.1);
        const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.12), mats.headlight);
        hlL.position.set(-0.98, 0.95, 4.14);
        const hlR = hlL.clone(); hlR.position.x = 0.98;
        const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.12), mats.redGlow);
        tlL.position.set(-0.98, 1.0, -4.14);
        const tlR = tlL.clone(); tlR.position.x = 0.98;
        body.add(lower, upper, roof, wind, sideWinL, sideWinR, routeBoard, hlL, hlR, tlL, tlR);
        addWheel(-1.38, 0.56, 2.65); addWheel(1.38, 0.56, 2.65);
        addWheel(-1.38, 0.56, -2.55); addWheel(1.38, 0.56, -2.55);
    } else {
        const paint = new THREE.MeshStandardMaterial({ color: customColor || pick(['#38bdf8', '#f97316', '#ec4899', '#a855f7', '#cbd5e1', '#10b981']), roughness: 0.22, metalness: 0.26 });
        const hull = createSculptedCarMesh([
            [-2.05, 0.42], [2.05, 0.42], [2.1, 0.95], [1.2, 1.12], [0.55, 1.72], [-1.35, 1.72], [-1.95, 1.1]
        ], 1.96, paint);
        const glass = createSculptedCarMesh([
            [-1.28, 1.16], [0.52, 1.16], [1.12, 1.13], [0.48, 1.65], [-1.26, 1.65]
        ], 2.0, mats.glass);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.28, 0.12), mats.chrome);
        grille.position.set(0, 0.78, 2.12);
        const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.24, 0.22), mats.pole);
        bumperF.position.set(0, 0.5, 2.12);
        const bumperR = bumperF.clone(); bumperR.position.z = -2.08;
        const mirL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.16), paint);
        mirL.position.set(-1.1, 1.18, 0.65);
        const mirR = mirL.clone(); mirR.position.x = 1.1;
        const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.1), mats.headlight);
        hlL.position.set(-0.7, 0.82, 2.12);
        const hlR = hlL.clone(); hlR.position.x = 0.7;
        const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.1), mats.redGlow);
        tlL.position.set(-0.7, 0.84, -2.08);
        const tlR = tlL.clone(); tlR.position.x = 0.7;
        body.add(hull, glass, grille, bumperF, bumperR, mirL, mirR, hlL, hlR, tlL, tlR);
        addWheel(-1.05, 0.48, 1.28); addWheel(1.05, 0.48, 1.28);
        addWheel(-1.05, 0.48, -1.28); addWheel(1.05, 0.48, -1.28);
    }

    return { root, body, wheels, beaconA, beaconB, scoop, pedals, dumpBed, sandMound, pistonMesh };
}

