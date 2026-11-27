import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { WEST_ISLAND_CENTER, WEST_BRIDGE_Z, RIVER_WATER_Y } from '../config/constants.js';
import { clamp } from '../utils/Math.js';
import { makeSignSprite, mountSignOnPole } from '../utils/Textures.js';
import { getWestIslandTerrainHeight } from '../systems/Terrain.js';
import { buildContainerYard } from './Landmarks.js';
import { spawnExplodingBarrel } from './Props.js';
import { engine, state } from '../core/State.js';

export function buildPaschimTapuIsland(city) {
    const { mats } = engine;
    const wIsl = new THREE.Group();
    const detailGrp = new THREE.Group();
    state.westIslandDetailGroup = detailGrp;

    const wWaterGeo = new THREE.PlaneGeometry(760, 920, 40, 100);
    wWaterGeo.rotateX(-Math.PI / 2);
    const wWaterMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uWaterY: { value: RIVER_WATER_Y } },
        vertexShader: `
            uniform float uTime;
            varying vec3 vWorldPos;
            void main() {
                vec4 wp = modelMatrix * vec4(position, 1.0);
                wp.y += sin(wp.z * 0.15 + uTime * 1.9) * 0.045 + cos(wp.x * 0.21 - uTime * 1.5) * 0.03;
                vWorldPos = wp.xyz;
                gl_Position = projectionMatrix * viewMatrix * wp;
            }
        `,
        fragmentShader: `
            uniform float uTime;
            varying vec3 vWorldPos;
            float westCoast(float x, float z) {
                vec2 d = vec2(x + 660.0, z - 40.0);
                float ang = atan(d.y, d.x);
                float r = 162.0 + cos(ang * 2.0 + 0.4) * 16.0 + sin(ang * 4.0 - 0.7) * 10.0 + cos(ang * 6.0 + 1.2) * 5.0;
                return length(d) - r;
            }
            void main() {
                float mainDepth = -302.0 - vWorldPos.x;
                if (mainDepth < -1.5) discard;
                float islDepth = westCoast(vWorldPos.x, vWorldPos.z);
                if (islDepth < -2.0) discard;
                float depth = min(mainDepth, islDepth);
                float dNorm = clamp(depth / 28.0, 0.0, 1.0);
                vec3 col = mix(vec3(0.22, 0.44, 0.48), vec3(0.03, 0.22, 0.35), smoothstep(0.0, 0.85, dNorm));
                float glint = smoothstep(0.74, 0.98, (sin(vWorldPos.z * 0.48 + uTime * 3.0) + cos(vWorldPos.x * 0.72 - uTime * 2.1)) * 0.5);
                col += vec3(0.24, 0.34, 0.36) * glint;
                float foamWave = sin(vWorldPos.z * 0.3 + vWorldPos.x * 0.22 - uTime * 2.6) * 0.45;
                float foam = 1.0 - smoothstep(0.0, 1.55, abs(depth - foamWave * 0.55));
                col = mix(col, vec3(0.92, 0.96, 0.98), foam * 0.72);
                gl_FragColor = vec4(col, smoothstep(-0.8, 0.9, depth) * 0.88);
            }
        `
    });
    const wWaterMesh = new THREE.Mesh(wWaterGeo, wWaterMat);
    wWaterMesh.position.set(-670, RIVER_WATER_Y, 0);
    wIsl.add(wWaterMesh);
    state.westWaterMat = wWaterMat;

    const tGeo = new THREE.PlaneGeometry(380, 380, 84, 84);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const cWet = new THREE.Color('#3f352e');
    const cSand = new THREE.Color('#d97706');
    const cLaterite = new THREE.Color('#9a3412');
    const cScrub = new THREE.Color('#365314');
    const cCliff = new THREE.Color('#475569');
    const cRoad = new THREE.Color('#1e293b');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
        const wx = pos.getX(i) + WEST_ISLAND_CENTER.x;
        const wz = pos.getZ(i) + WEST_ISLAND_CENTER.z;
        const wy = getWestIslandTerrainHeight(wx, wz);
        pos.setY(i, wy);

        const relH = wy - RIVER_WATER_Y;
        const n = Math.cos(wx * 0.07 - wz * 0.05) * 0.5 + 0.5;
        if (relH <= 0.2) tmp.copy(cWet).lerp(cSand, 0.25);
        else if (relH <= 1.35) tmp.copy(cSand).lerp(cLaterite, clamp((relH - 0.8) / 0.55, 0, 1));
        else if (wy > 5.0) tmp.copy(cLaterite).lerp(cCliff, clamp((wy - 5.0) / 2.5, 0, 1) * 0.75);
        else tmp.copy(cLaterite).lerp(cScrub, 0.4 + n * 0.45);

        if ((wx >= -790 && wx <= -496 && Math.abs(wz - WEST_BRIDGE_Z) < 5.8) || (wz >= -105 && wz <= 155 && Math.abs(wx + 620) < 5.4)) {
            tmp.copy(cRoad);
        }
        cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    tGeo.computeVertexNormals();
    const tMesh = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    tMesh.position.set(WEST_ISLAND_CENTER.x, 0, WEST_ISLAND_CENTER.z);
    tMesh.receiveShadow = true;
    wIsl.add(tMesh);

    const roadMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.86 });
    const addRoad = (x1, z1, x2, z2, w) => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const rm = new THREE.Mesh(new THREE.PlaneGeometry(len, w), roadMat);
        rm.rotation.x = -Math.PI / 2;
        rm.rotation.z = -Math.atan2(z2 - z1, x2 - x1);
        rm.position.set((x1 + x2) / 2, 2.13, (z1 + z2) / 2);
        wIsl.add(rm);
    };
    addRoad(-788, WEST_BRIDGE_Z, -500, WEST_BRIDGE_Z, 9.2);
    addRoad(-620, -100, -620, 150, 8.6);

    const treePts = [];
    for (let i = 0; i < 200 && treePts.length < 110; i++) {
        const ang = (i * 2.39996) % (Math.PI * 2);
        const rad = 20 + ((i * 31) % 135);
        const tx = WEST_ISLAND_CENTER.x + Math.cos(ang) * rad;
        const tz = WEST_ISLAND_CENTER.z + Math.sin(ang) * rad;
        const ty = getWestIslandTerrainHeight(tx, tz);
        if (ty < 0.9) continue;
        if (Math.abs(tz - WEST_BRIDGE_Z) < 11 || Math.abs(tx + 620) < 10) continue;
        if (Math.hypot(tx + 740, tz - 120) < 22 || Math.hypot(tx + 535, tz + 20) < 24 || Math.hypot(tx + 625, tz - 10) < 18) continue;
        treePts.push({ x: tx, y: ty, z: tz, s: 0.85 + (i % 4) * 0.16 });
    }
    const tInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.35, 4.6, 5), mats.wood, treePts.length);
    const cInst = new THREE.InstancedMesh(new THREE.ConeGeometry(2.1, 4.2, 6), new THREE.MeshStandardMaterial({ color: '#065f46', roughness: 0.85 }), treePts.length);
    const dum = new THREE.Object3D();
    treePts.forEach((tp, idx) => {
        dum.position.set(tp.x, tp.y + 2.3 * tp.s, tp.z); dum.scale.setScalar(tp.s); dum.updateMatrix();
        tInst.setMatrixAt(idx, dum.matrix);
        dum.position.set(tp.x, tp.y + 5.2 * tp.s, tp.z); dum.updateMatrix();
        cInst.setMatrixAt(idx, dum.matrix);
    });
    wIsl.add(tInst, cInst);

    [
        { x: -420, z: -60, rot: 0.3 }, { x: -460, z: 120, rot: -0.5 },
        { x: -350, z: 150, rot: 0.8 }, { x: -495, z: -25, rot: 0.1 }
    ].forEach((bp, i) => {
        const boat = new THREE.Group();
        const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 6.4), new THREE.MeshStandardMaterial({ color: '#7f1d1d' }));
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.3, 2.0), mats.concrete);
        cabin.position.set(0, 1.0, -1.2);
        boat.add(hull, cabin);
        boat.position.set(bp.x, RIVER_WATER_Y + 0.15, bp.z);
        boat.rotation.y = bp.rot;
        wIsl.add(boat);
        state.floatingRiverProps.push({ mesh: boat, baseY: RIVER_WATER_Y + 0.15, phase: i * 1.9 + 0.3 });
    });

    const addLandmark = (x, z, label, color, type, icon) => {
        const y = getWestIslandTerrainHeight(x, z);
        const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.5, 24), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(x, y + 0.14, z);
        const sp = makeSignSprite(label, color, '#ffffff');
        mountSignOnPole(wIsl, sp, x + 4.8, y + 3.2, z, y);
        wIsl.add(ring);
        state.landmarks.push({ x, z, label, color, type, icon });
    };
    const addBldg = (x, z, w, h, d, col, rCol = '#334155') => {
        const y = getWestIslandTerrainHeight(x, z);
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.82 }));
        b.position.set(x, y + h / 2, z); b.castShadow = true; b.receiveShadow = true;
        const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.35, d + 0.5), new THREE.MeshStandardMaterial({ color: rCol }));
        r.position.set(x, y + h + 0.15, z);
        wIsl.add(b, r);
        state.buildings.push({ x, z, hw: w / 2 + 0.3, hd: d / 2 + 0.3 });
        return y;
    };

    const fY = addBldg(-740, 120, 18, 5.5, 16, '#b45309', '#78350f');
    const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 16, 12), new THREE.MeshStandardMaterial({ color: '#f8fafc' }));
    lhBase.position.set(-752, fY + 8, 126);
    const lhBand = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.85, 4.5, 12), new THREE.MeshStandardMaterial({ color: '#dc2626' }));
    lhBand.position.set(-752, fY + 9, 126);
    const lhGlow = new THREE.Mesh(new THREE.SphereGeometry(1.3, 10, 10), mats.headlight);
    lhGlow.position.set(-752, fY + 16.6, 126);
    wIsl.add(lhBase, lhBand, lhGlow);
    addLandmark(-740, 120, '🏰 KONKAN SEA FORT', '#d97706', 'fort', '🏰');

    buildContainerYard(wIsl, -535, -20);
    addLandmark(-535, -20, '⚓ PASCHIM HARBOUR', '#0284c7', 'harbour', '⚓');

    addBldg(-562, 112, 7.5, 3.2, 5.2, '#fb923c', '#fde047');
    addBldg(-550, 122, 6.8, 3.0, 4.8, '#38bdf8', '#f97316');
    addLandmark(-560, 115, '🏖️ GOA SHACK BEACH', '#f59e0b', 'beach_w', '🏖️');

    [-735, -720, -705].forEach((wx, i) => {
        const wz = -60 + (i % 2 === 0 ? -10 : 12);
        const wy = getWestIslandTerrainHeight(wx, wz);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, 18, 8), new THREE.MeshStandardMaterial({ color: '#f8fafc' }));
        mast.position.set(wx, wy + 9, wz);
        const blades = new THREE.Mesh(new THREE.BoxGeometry(0.35, 11, 0.5), new THREE.MeshStandardMaterial({ color: '#e2e8f0' }));
        blades.position.set(wx, wy + 18, wz + 0.6);
        blades.rotation.z = i * 0.9;
        wIsl.add(mast, blades);
    });
    addLandmark(-720, -60, '⚡ COASTAL WIND FARM', '#22c55e', 'windfarm', '⚡');

    addBldg(-798, 28, 12, 4.6, 8, '#475569', '#991b1b');
    spawnExplodingBarrel(wIsl, -788, 34);
    spawnExplodingBarrel(wIsl, -792, 20);
    addLandmark(-795, 30, '☠️ SMUGGLER COVE', '#ef4444', 'cove', '☠️');

    wIsl.add(detailGrp);
    city.add(wIsl);
}

