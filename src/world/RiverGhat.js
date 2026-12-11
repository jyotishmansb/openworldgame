import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { RIVER_WATER_Y } from '../config/constants.js';
import { clamp, rand } from '../utils/Math.js';
import { makeSignSprite } from '../utils/Textures.js';
import { getRiverShoreX, getRiverTerrainHeight } from '../systems/Terrain.js';
import { engine, state } from '../core/State.js';

export function buildRiverSandGhat(city) {
    const { mats } = engine;
    state.sandZones = [];
    state.checkpoints = [];
    state.sandDropoffs = [];
    state.floatingRiverProps = [];

    // 1. Subdivided Organic Sloped Riverbank Terrain (x = 288.5..384.5, z = -315..315)
    const tWidth = 96;
    const tLength = 630;
    const tOriginX = 288.5 + tWidth / 2;
    const terrainGeo = new THREE.PlaneGeometry(tWidth, tLength, 72, 180);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);

    const cWet = new THREE.Color('#4a3f35');
    const cSandA = new THREE.Color('#d2b48c');
    const cSandB = new THREE.Color('#c2a278');
    const cDirt = new THREE.Color('#7a5c3e');
    const cGrass = new THREE.Color('#5a6e3a');
    const cRut = new THREE.Color('#4e3b2a');
    const tmpC = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
        const wx = posAttr.getX(i) + tOriginX;
        const wz = posAttr.getZ(i);
        const wy = getRiverTerrainHeight(wx, wz);
        posAttr.setY(i, wy);

        const speck = (Math.sin(wx * 1.7 + wz * 2.3) * 0.5 + 0.5) * 0.65 + (Math.cos(wx * 3.1 - wz * 1.9) * 0.5 + 0.5) * 0.35;
        const relH = wy - RIVER_WATER_Y;

        if (relH <= 0.15) {
            const wetBlend = clamp((relH + 0.25) / 0.4, 0, 1);
            tmpC.copy(cWet).lerp(cSandB, wetBlend * 0.25);
        } else if (relH <= 1.15 && wx > 294) {
            tmpC.copy(cSandA).lerp(cSandB, speck);
            if (relH < 0.28) {
                tmpC.lerp(cWet, 1 - (relH - 0.15) / 0.13);
            }
        } else {
            const grassPatch = Math.sin(wx * 0.22 + wz * 0.18) * 0.5 + 0.5;
            tmpC.copy(cDirt).lerp(cGrass, clamp(grassPatch * 0.85, 0, 1));
        }

        for (const gz of [-150, 0, 150]) {
            const dz = Math.abs(wz - gz);
            if (dz < 4.5 && wx < 314) {
                const rutStrength = Math.abs(dz - 1.35) < 0.85 ? 0.65 : 0.28;
                tmpC.lerp(cRut, rutStrength * (1 - dz / 4.5));
            }
        }
        if (wx > 290.5 && wx < 296.5 && Math.abs(wz) < 235) {
            tmpC.lerp(cDirt, 0.55);
        }

        colors[i * 3] = tmpC.r;
        colors[i * 3 + 1] = tmpC.g;
        colors[i * 3 + 2] = tmpC.b;
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.04
    });
    terrainMat.onBeforeCompile = (shader) => {
        shader.uniforms.uWaterY = { value: RIVER_WATER_Y };
        shader.vertexShader = 'varying vec3 vRiverWorldPos;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvRiverWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        );
        shader.fragmentShader = 'uniform float uWaterY;\nvarying vec3 vRiverWorldPos;\n' + shader.fragmentShader.replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            float wetMask = 1.0 - smoothstep(uWaterY + 0.05, uWaterY + 0.26, vRiverWorldPos.y);
            roughnessFactor = mix(roughnessFactor, 0.25, wetMask);`
        );
    };

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.position.set(tOriginX, 0, 0);
    terrainMesh.receiveShadow = true;
    city.add(terrainMesh);

    // 2. Layered Animated River & Island-Surrounding Water Shader (1 draw call!)
    const waterGeo = new THREE.PlaneGeometry(780, 920, 48, 120);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
            uTime: { value: 0 },
            uWaterY: { value: RIVER_WATER_Y }
        },
        vertexShader: `
            uniform float uTime;
            varying vec3 vWorldPos;
            void main() {
                vec3 pos = position;
                vec4 wp = modelMatrix * vec4(pos, 1.0);
                float wave = sin(wp.z * 0.16 - uTime * 2.0) * 0.04 + cos(wp.x * 0.22 + uTime * 1.4) * 0.03;
                wp.y += wave;
                vWorldPos = wp.xyz;
                gl_Position = projectionMatrix * viewMatrix * wp;
            }
        `,
        fragmentShader: `
            uniform float uTime;
            varying vec3 vWorldPos;
            float shoreCurve(float z) {
                return 322.0 + sin(z * 0.021) * 5.4 + cos(z * 0.052 + 1.1) * 2.9 + sin(z * 0.115 + 0.4) * 1.15;
            }
            float islandCoast(float x, float z) {
                vec2 d = vec2(x - 690.0, z + 20.0);
                float ang = atan(d.y, d.x);
                float r = 184.0 + sin(ang * 3.0 + 0.6) * 14.0 + cos(ang * 5.0 - 0.9) * 9.0 + sin(ang * 7.0 + 1.4) * 4.5;
                float ellip = length(d) - r;
                vec2 apD = max(vec2(0.0), abs(vec2(x - 690.0, z + 225.0)) - vec2(170.0, 62.0));
                float apDist = length(apD) - 18.0;
                return min(ellip, apDist);
            }
            void main() {
                float sx = shoreCurve(vWorldPos.z);
                float mainDepth = vWorldPos.x - sx;
                if (mainDepth < -1.2) discard;

                float islDepth = islandCoast(vWorldPos.x, vWorldPos.z);
                if (islDepth < -2.0) discard;

                float depth = min(mainDepth, islDepth);
                float dNorm = clamp(depth / 26.0, 0.0, 1.0);
                vec3 shallowCol = vec3(0.28, 0.47, 0.42);
                vec3 deepCol = vec3(0.04, 0.26, 0.36);
                vec3 col = mix(shallowCol, deepCol, smoothstep(0.0, 0.85, dNorm));

                float r1 = sin(vWorldPos.z * 0.52 - uTime * 3.2 + sin(vWorldPos.x * 0.5) * 2.0);
                float r2 = cos(vWorldPos.x * 0.78 + vWorldPos.z * 0.32 - uTime * 2.1);
                float glint = smoothstep(0.72, 0.98, (r1 + r2) * 0.5);
                col += vec3(0.26, 0.35, 0.34) * glint;

                float foamWave = sin(vWorldPos.z * 0.32 + vWorldPos.x * 0.24 - uTime * 2.8) * 0.45;
                float foamBand = 1.0 - smoothstep(0.0, 1.55, abs(depth - foamWave * 0.55));
                col = mix(col, vec3(0.92, 0.96, 0.98), foamBand * 0.72);

                float alpha = smoothstep(-0.8, 0.9, depth) * 0.87;
                gl_FragColor = vec4(col, alpha);
            }
        `
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(702, RIVER_WATER_Y, 0);
    city.add(waterMesh);
    state.riverWaterMesh = waterMesh;
    state.riverWaterMat = waterMat;

    // 3. Instanced Tall River Reeds / Kans Grass (Kash Phool) with wind sway
    const reedCount = 260;
    const reedGeo = new THREE.ConeGeometry(0.11, 2.2, 5);
    reedGeo.translate(0, 1.1, 0);
    const reedMat = new THREE.MeshStandardMaterial({ color: '#657c3a', roughness: 0.88 });
    const plumeGeo = new THREE.CylinderGeometry(0.05, 0.12, 0.65, 5);
    plumeGeo.translate(0, 2.25, 0);
    const plumeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.95 });

    const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
    const plumeInst = new THREE.InstancedMesh(plumeGeo, plumeMat, reedCount);
    const dummy = new THREE.Object3D();
    let rIdx = 0;
    for (let k = 0; k < reedCount * 2 && rIdx < reedCount; k++) {
        const rz = rand(-285, 285);
        if (Math.abs(rz + 150) < 11 || Math.abs(rz) < 11 || Math.abs(rz - 150) < 11) continue;
        const sx = getRiverShoreX(rz);
        const rx = sx - rand(0.5, 6.5);
        const ry = getRiverTerrainHeight(rx, rz);
        if (ry < RIVER_WATER_Y + 0.02 || ry > RIVER_WATER_Y + 0.62) continue;

        dummy.position.set(rx, ry - 0.05, rz);
        dummy.rotation.set(rand(-0.14, 0.14), rand(0, Math.PI * 2), rand(-0.14, 0.14));
        dummy.scale.setScalar(rand(0.75, 1.35));
        dummy.updateMatrix();
        reedInst.setMatrixAt(rIdx, dummy.matrix);
        plumeInst.setMatrixAt(rIdx, dummy.matrix);
        rIdx++;
    }
    reedInst.count = rIdx;
    plumeInst.count = rIdx;
    city.add(reedInst, plumeInst);

    // 4. Instanced Smooth River Pebbles & Boulders near waterline
    const pebbleCount = 180;
    const pebbleGeo = new THREE.DodecahedronGeometry(0.55, 1);
    const pebbleMat = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.72 });
    const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
    for (let i = 0; i < pebbleCount; i++) {
        const pz = rand(-285, 285);
        const sx = getRiverShoreX(pz);
        const px = sx - rand(-1.5, 8.5);
        const py = getRiverTerrainHeight(px, pz);
        dummy.position.set(px, py - 0.14, pz);
        dummy.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
        dummy.scale.set(rand(0.5, 1.5), rand(0.32, 0.7), rand(0.5, 1.4));
        dummy.updateMatrix();
        pebbleInst.setMatrixAt(i, dummy.matrix);
    }
    pebbleInst.receiveShadow = true;
    city.add(pebbleInst);

    // 5. Driftwood Logs washed up on sandbars + Narrow Alley Boulders
    const driftMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.92 });
    for (let i = 0; i < 22; i++) {
        const dz = rand(-270, 270);
        if (Math.abs(dz + 150) < 11 || Math.abs(dz) < 11 || Math.abs(dz - 150) < 11) continue;
        const dx = getRiverShoreX(dz) - rand(1.5, 7.0);
        const dy = getRiverTerrainHeight(dx, dz);
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, rand(2.4, 4.2), 6), driftMat);
        log.position.set(dx, dy + 0.12, dz);
        log.rotation.set(Math.PI / 2 + rand(-0.1, 0.1), rand(0, Math.PI), rand(-0.15, 0.15));
        log.castShadow = true;
        city.add(log);
    }

    for (let az = -210; az <= 210; az += 38) {
        if (Math.abs(az + 150) < 12 || Math.abs(az) < 12 || Math.abs(az - 150) < 12) continue;
        const rx = 290.2 + (az % 76 === 0 ? 6.2 : 0);
        const ry = getRiverTerrainHeight(rx, az);
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mats.concrete);
        rock.position.set(rx, ry + 0.45, az);
        rock.castShadow = true;
        city.add(rock);
    }

    // 6. Lived-In Ghat Details: Wooden Country Boats, Moored Sand Barges, Mooring Posts & Bamboo Walkways
    const boatWood = new THREE.MeshStandardMaterial({ color: '#6b3e26', roughness: 0.85 });
    const createCountryBoat = () => {
        const bg = new THREE.Group();
        const hull = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 5.2), boatWood);
        hull.position.y = 0.25; hull.castShadow = true;
        const bow = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.5, 4), boatWood);
        bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
        bow.position.set(0, 0.35, 3.1);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.45), mats.bamboo);
        bench.position.set(0, 0.58, 0.4);
        bg.add(hull, bow, bench);
        return bg;
    };

    [-115, 42, 188].forEach((bz, i) => {
        const bx = getRiverShoreX(bz) - 1.2;
        const by = getRiverTerrainHeight(bx, bz);
        const boat = createCountryBoat();
        boat.position.set(bx, by + 0.1, bz);
        boat.rotation.set(-0.08, Math.PI * 0.42 + i * 0.25, 0.06);
        city.add(boat);

        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.5, 6), driftMat);
        const px = bx - 3.6, pz = bz - 2.0;
        post.position.set(px, getRiverTerrainHeight(px, pz) + 0.65, pz);
        const rope = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 6, 12), mats.bamboo);
        rope.rotation.x = Math.PI / 2;
        rope.position.set(px, getRiverTerrainHeight(px, pz) + 0.12, pz);
        city.add(post, rope);
    });

    [-170, -45, 65, 175].forEach((fz, i) => {
        const fx = getRiverShoreX(fz) + rand(6.5, 14.0);
        const prop = createCountryBoat();
        if (i % 2 === 1) prop.scale.set(1.35, 1.15, 1.45);
        prop.position.set(fx, RIVER_WATER_Y + 0.05, fz);
        prop.rotation.y = rand(-0.4, 0.4);
        city.add(prop);
        state.floatingRiverProps.push({ mesh: prop, baseY: RIVER_WATER_Y + 0.05, phase: i * 1.4 });
    });

    // 7. 3 Wooden Plank Ramps, Bamboo Walkways, Loading Zones & Idling JCB Excavators
    const plankMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 });
    const ghatZs = [-150, 0, 150];
    ghatZs.forEach((gz, idx) => {
        for (let px = 289.2; px <= 303.5; px += 1.5) {
            const py = getRiverTerrainHeight(px, gz);
            const pyNext = getRiverTerrainHeight(px + 1.0, gz);
            const plank = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 8.2), plankMat);
            plank.position.set(px, py + 0.07, gz);
            plank.rotation.z = Math.atan2(pyNext - py, 1.0);
            plank.receiveShadow = true;
            city.add(plank);
        }

        for (let bx = 314; bx <= 320; bx += 1.2) {
            const by = getRiverTerrainHeight(bx, gz + 6.8);
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.2, 6), mats.bamboo);
            pole.rotation.x = Math.PI / 2;
            pole.position.set(bx, by + 0.12, gz + 6.8);
            city.add(pole);
        }

        const lx = 310, lz = gz;
        const ly = getRiverTerrainHeight(lx, lz);
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(4.2, 5.4, 24),
            new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(lx, ly + 0.12, lz);
        const sign = makeSignSprite(`⛏️ GHAT #${idx + 1} LOAD`, '#d97706', '#ffffff');
        sign.position.set(lx, ly + 5.2, lz);
        city.add(ring, sign);

        const ex = lx + 7.8, ez = lz;
        const ey = getRiverTerrainHeight(ex, ez);
        const excGroup = new THREE.Group();
        excGroup.position.set(ex, ey + 0.05, ez);
        excGroup.rotation.y = -Math.PI / 2;

        const yel = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.42 });
        const iron = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65 });
        const baseTracks = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.7, 3.6), iron);
        baseTracks.position.y = 0.35;
        const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 2.8), yel);
        cabBody.position.set(0, 1.45, -0.2); cabBody.castShadow = true;
        const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 1.5), mats.glass);
        cabGlass.position.set(0.45, 2.0, 0.4);

        const boomGroup = new THREE.Group();
        boomGroup.position.set(-0.35, 1.65, 1.0);
        const boom1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 3.6), yel);
        boom1.position.set(0, 1.15, 1.3); boom1.rotation.x = -0.65;
        const armGroup = new THREE.Group();
        armGroup.position.set(0, 2.2, 2.65);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 2.8), yel);
        arm.position.set(0, -1.0, 0.7); arm.rotation.x = 0.85;
        const bucket = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.85, 1.1), iron);
        bucket.position.set(0, -2.0, 1.45); bucket.castShadow = true;
        armGroup.add(arm, bucket);
        boomGroup.add(boom1, armGroup);
        excGroup.add(baseTracks, cabBody, cabGlass, boomGroup);
        city.add(excGroup);

        state.sandZones.push({
            id: idx, x: lx, y: ly, z: lz, r: 8.5,
            ring, excGroup, boomGroup, armGroup,
            scoopPhase: idx * 1.2, active: false
        });

        const cx = 285.5, cz = gz;
        const cpGroup = new THREE.Group();
        cpGroup.position.set(cx, 0, cz);

        const booth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 2.4), new THREE.MeshLambertMaterial({ color: '#7f1d1d' }));
        booth.position.set(0, 1.4, -5.6); booth.castShadow = true;
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.25, 2.9), mats.hazard);
        roof.position.set(0, 2.9, -5.6);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.4, 8), mats.pole);
        post.position.set(0, 0.7, -4.1);

        const armPivot = new THREE.Group();
        armPivot.position.set(0, 1.25, -4.1);
        const barrierBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 8.2), mats.hazard);
        barrierBar.position.set(0, 0, 4.1);
        barrierBar.castShadow = true;
        armPivot.add(barrierBar);

        const cpSign = makeSignSprite('☠️ MAFIA AMBUSH POINT (RAM)', '#991b1b', '#fef08a');
        cpSign.position.set(0, 4.5, 0);
        cpGroup.add(booth, roof, post, armPivot, cpSign);
        city.add(cpGroup);

        state.checkpoints.push({
            id: idx, x: cx, z: cz, armPivot,
            openTimer: 0, brokenTimer: 0, warned: false
        });
    });

    // 9. 3 Sand Drop-Off Zones across the city
    const dropoffs = [
        {
            id: 'godown', name: 'Black-Market Godown', x: 168, z: 168,
            type: 'BLACK_MARKET', color: '#f97316',
            label: '💰 BLACK-MARKET GODOWN (MAX CASH)',
            minPay: 15000, maxPay: 60000, clearStars: 0
        },
        {
            id: 'flyover_east', name: 'East Govt Flyover Site', x: 56, z: -112,
            type: 'GOVT_FLYOVER', color: '#06b6d4',
            label: '🏛️ GOVT FLYOVER (CLEARS 2★ HEAT)',
            minPay: 10000, maxPay: 35000, clearStars: 2
        },
        {
            id: 'flyover_south', name: 'South Govt Flyover Site', x: -56, z: 168,
            type: 'GOVT_FLYOVER', color: '#06b6d4',
            label: '🏛️ GOVT FLYOVER (CLEARS 2★ HEAT)',
            minPay: 10000, maxPay: 35000, clearStars: 2
        }
    ];

    dropoffs.forEach((d) => {
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(5.2, 6.6, 24),
            new THREE.MeshBasicMaterial({ color: d.color, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(d.x, 0.16, d.z);
        city.add(ring);
        let sign = null;
        if (d.id !== 'godown') {
            sign = makeSignSprite(d.label, d.type === 'BLACK_MARKET' ? '#c2410c' : '#0e7490', '#ffffff');
            sign.position.set(d.x, 5.6, d.z);
            city.add(sign);
        }
        state.sandDropoffs.push({ ...d, ring, sign, r: 9.5 });
    });
}

