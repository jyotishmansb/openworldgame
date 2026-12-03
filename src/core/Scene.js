import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { WORLD_HALF } from '../config/constants.js';
import { engine, state } from './State.js';
import { webglCanvas } from '../ui/DOM.js';
import { makeGroundTexture, makeHazardTexture, makeTruckBackTexture } from '../utils/Textures.js';

export function initThree() {
    const isMobileTouch = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
    const renderer = new THREE.WebGLRenderer({ canvas: webglCanvas, antialias: !isMobileTouch, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileTouch ? 1.0 : 1.25));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = !isMobileTouch;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#bae6fd');
    scene.fog = new THREE.FogExp2('#bae6fd', 0.0020);

    const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.4, 1080);

    // Gradient sky dome (warm horizon -> crisp mid-sky -> deep zenith)
    const skyGeo = new THREE.SphereGeometry(940, 18, 10);
    const posAttr = skyGeo.attributes.position;
    const skyColors = new Float32Array(posAttr.count * 3);
    const cZenith = new THREE.Color('#0284c7');
    const cMid = new THREE.Color('#38bdf8');
    const cHorizon = new THREE.Color('#dbeafe');
    const cWarm = new THREE.Color('#fde68a');
    const tmpCol = new THREE.Color();
    for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const h = Math.max(0, Math.min(1, vy / 940));
        if (h < 0.22) {
            tmpCol.copy(cHorizon).lerp(cMid, h / 0.22);
        } else {
            tmpCol.copy(cMid).lerp(cZenith, (h - 0.22) / 0.78);
        }
        // Subtle warm sun glow on the horizon toward sunLight (65, 92, 52)
        const sunDot = Math.max(0, (vx * 0.65 + vz * 0.52) / 940);
        tmpCol.lerp(cWarm, Math.pow(sunDot, 3) * (1 - h) * 0.45);
        skyColors[i * 3] = tmpCol.r;
        skyColors[i * 3 + 1] = tmpCol.g;
        skyColors[i * 3 + 2] = tmpCol.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
    const skyDome = new THREE.Mesh(
        skyGeo,
        new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    scene.add(skyDome);

    // Extended outer sea & coastal horizon ring so ground/sea never end as a flat rectangle
    const outerSea = new THREE.Mesh(
        new THREE.PlaneGeometry(2400, 2400),
        new THREE.MeshLambertMaterial({ color: '#0e7490' })
    );
    outerSea.rotation.x = -Math.PI / 2;
    outerSea.position.y = -1.15;
    scene.add(outerSea);

    // Instanced distant mountain/coastal ridge silhouette (1 draw call)
    const ridgeMat = new THREE.MeshLambertMaterial({ color: '#475569' });
    const ridgeGeo = new THREE.ConeGeometry(120, 80, 5);
    const ridgeInst = new THREE.InstancedMesh(ridgeGeo, ridgeMat, 26);
    const dummy = new THREE.Object3D();
    for (let ri = 0; ri < 26; ri++) {
        const ang = (ri / 26) * Math.PI * 2;
        const distR = 780 + (ri % 3) * 60;
        dummy.position.set(Math.cos(ang) * distR, 26 + (ri % 4) * 7, Math.sin(ang) * distR);
        dummy.scale.set(1.2 + (ri % 3) * 0.35, 0.8 + (ri % 4) * 0.3, 1.0);
        dummy.rotation.set(0, ang, 0);
        dummy.updateMatrix();
        ridgeInst.setMatrixAt(ri, dummy.matrix);
    }
    ridgeInst.instanceMatrix.needsUpdate = true;
    scene.add(ridgeInst);

    // Instanced lightweight cloud puffs (1 draw call)
    const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.74 });
    const cloudGeo = new THREE.SphereGeometry(14, 6, 4);
    const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, 36);
    let cIdx = 0;
    for (let ci = 0; ci < 12; ci++) {
        const ang = (ci / 12) * Math.PI * 2 + 0.2;
        const rad = 240 + (ci % 3) * 165;
        const cx = Math.cos(ang) * rad;
        const cy = 108 + (ci % 4) * 10;
        const cz = Math.sin(ang) * rad;
        for (let pi = 0; pi < 3; pi++) {
            dummy.position.set(cx + (pi - 1) * 16, cy + (pi === 1 ? 4 : 0), cz + (pi % 2) * 6);
            dummy.scale.set(1.4, 0.55, 1.0);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            cloudInst.setMatrixAt(cIdx++, dummy.matrix);
        }
    }
    cloudInst.instanceMatrix.needsUpdate = true;
    scene.add(cloudInst);

    const hemi = new THREE.HemisphereLight('#fff4de', '#475569', 0.98);
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight('#ffd7a0', 2.38);
    sunLight.position.set(65, 92, 52);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 512;
    sunLight.shadow.mapSize.height = 512;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 150;
    const d = 38;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);
    scene.add(sunLight.target);

    const geos = {
        wheel: new THREE.CylinderGeometry(0.52, 0.52, 0.38, 12),
        bigWheel: new THREE.CylinderGeometry(0.84, 0.84, 0.58, 12),
        thinWheel: new THREE.TorusGeometry(0.45, 0.08, 6, 14),
        bikeWheel: new THREE.CylinderGeometry(0.42, 0.42, 0.22, 12),
        cone: new THREE.ConeGeometry(0.38, 0.95, 8),
        note: new THREE.BoxGeometry(0.55, 0.015, 0.26),
        particle: new THREE.BoxGeometry(0.42, 0.42, 0.42),
        bullet: new THREE.CylinderGeometry(0.06, 0.06, 1.2, 5),
        bomb: new THREE.SphereGeometry(0.36, 10, 10),
        barrel: new THREE.CylinderGeometry(0.65, 0.65, 1.5, 12)
    };
    geos.wheel.rotateZ(Math.PI / 2);
    geos.bigWheel.rotateZ(Math.PI / 2);
    geos.thinWheel.rotateY(Math.PI / 2);
    geos.bikeWheel.rotateZ(Math.PI / 2);
    geos.bullet.rotateX(Math.PI / 2);

    const hazardTex = makeHazardTexture();
    const truckBackTex = makeTruckBackTexture();

    const mats = {
        tire: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 }),
        chrome: new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.7, roughness: 0.25 }),
        glass: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.1, metalness: 0.72 }),
        winGlass: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.15, metalness: 0.55, emissive: '#fef3c7', emissiveIntensity: 0.16 }),
        concrete: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.92 }),
        darkConc: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.95 }),
        hazard: new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.7 }),
        rebar: new THREE.MeshStandardMaterial({ color: '#7c2d12', metalness: 0.5, roughness: 0.7 }),
        wood: new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.85 }),
        bamboo: new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.65 }),
        cone: new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.55 }),
        pole: new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.5, roughness: 0.5 }),
        cash: new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#15803d', emissiveIntensity: 0.5 }),
        gold: new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.45 }),
        headlight: new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#facc15', emissiveIntensity: 1.4 }),
        redGlow: new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.8 }),
        amberGlow: new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 1.6 }),
        blueGlow: new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 1.8 }),
        greenGlow: new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.3 }),
        skin: new THREE.MeshStandardMaterial({ color: '#c68642', roughness: 0.72 }),
        hitFlash: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
        bullet: new THREE.MeshBasicMaterial({ color: '#fef08a' }),
        fire: new THREE.MeshBasicMaterial({ color: '#ff6600', transparent: true, opacity: 0.88 }),
        smoke: new THREE.MeshBasicMaterial({ color: '#1e293b', transparent: true, opacity: 0.65 }),
        fuel: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35, metalness: 0.2 }),
        barrel: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35, metalness: 0.2 }),
        leather: new THREE.MeshStandardMaterial({ color: '#3e2723', roughness: 0.6 })
    };

    const groundTex = makeGroundTexture();
    const cityGroundW = 288.5 * 2;
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(cityGroundW, WORLD_HALF * 2 + 80),
        new THREE.MeshLambertMaterial({ map: groundTex })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.x = 0;
    ground.receiveShadow = true;
    scene.add(ground);

    const beaconGeo = new THREE.CylinderGeometry(1.3, 2.7, 72, 16, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
        color: '#facc15', transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false
    });
    state.beacon = new THREE.Mesh(beaconGeo, beaconMat);
    state.beacon.position.y = 36;
    state.beacon.visible = false;
    scene.add(state.beacon);

    state.waypointBeacon = new THREE.Mesh(
        beaconGeo,
        new THREE.MeshBasicMaterial({ color: '#ec4899', transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
    );
    state.waypointBeacon.position.y = 36;
    state.waypointBeacon.visible = false;
    scene.add(state.waypointBeacon);

    const aimReticleGroup = new THREE.Group();
    const aimReticleRing = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.58, 28),
        new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
    );
    aimReticleRing.rotation.x = -Math.PI / 2;
    const aimReticleDot = new THREE.Mesh(
        new THREE.CircleGeometry(0.14, 16),
        new THREE.MeshBasicMaterial({ color: '#fef08a', side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
    );
    aimReticleDot.rotation.x = -Math.PI / 2;
    aimReticleGroup.add(aimReticleRing, aimReticleDot);
    aimReticleGroup.visible = false;
    scene.add(aimReticleGroup);

    const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
    const aimLaserLine = new THREE.Line(
        laserGeo,
        new THREE.LineBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.32, depthWrite: false })
    );
    aimLaserLine.frustumCulled = false;
    aimLaserLine.visible = false;
    scene.add(aimLaserLine);

    const arcPts = [];
    for (let i = 0; i <= 20; i++) arcPts.push(new THREE.Vector3());
    const bombArcLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(arcPts),
        new THREE.LineBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.85, depthWrite: false })
    );
    bombArcLine.frustumCulled = false;
    bombArcLine.visible = false;
    scene.add(bombArcLine);

    const bombLandingRing = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1.15, 28),
        new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false })
    );
    bombLandingRing.rotation.x = -Math.PI / 2;
    bombLandingRing.visible = false;
    scene.add(bombLandingRing);

    const muzzleFlashMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.92 })
    );
    muzzleFlashMesh.visible = false;
    scene.add(muzzleFlashMesh);

    Object.assign(engine, {
        renderer, scene, camera, sunLight, geos, mats, truckBackTex,
        aimReticleGroup, aimReticleRing, aimReticleDot, aimLaserLine,
        bombArcLine, bombLandingRing, muzzleFlashMesh
    });
}

