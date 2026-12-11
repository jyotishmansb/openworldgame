import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { WEST_ISLAND_CENTER, WEST_BRIDGE_Z, RIVER_WATER_Y } from '../config/constants.js';
import { clamp, dist2D, rand } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { showToast, setNews, spawnComicPopup } from '../ui/Notifications.js';
import { addHeat } from '../police/WantedSystem.js';
import { spawnBurst } from '../systems/Pools.js';
import { makeSignSprite, mountSignOnPole, makeIslandDetailTexture } from '../utils/Textures.js';
import { getWestIslandTerrainHeight } from '../systems/Terrain.js';
import { buildContainerYard } from './Landmarks.js';
import { spawnExplodingBarrel } from './Props.js';
import { engine, shockwaves, state } from '../core/State.js';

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

    const tGeo = new THREE.PlaneGeometry(520, 520, 104, 104);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const cWet = new THREE.Color('#5c4b3c');
    const cSand = new THREE.Color('#e2be82');
    const cLaterite = new THREE.Color('#b45309');
    const cScrub = new THREE.Color('#4d7c0f');
    const cScrubDark = new THREE.Color('#3a5f14');
    const cRoad = new THREE.Color('#1e293b');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
        const wx = pos.getX(i) + WEST_ISLAND_CENTER.x;
        const wz = pos.getZ(i) + WEST_ISLAND_CENTER.z;
        const wy = getWestIslandTerrainHeight(wx, wz);
        pos.setY(i, wy);

        const relH = wy - RIVER_WATER_Y;
        const n1 = Math.cos(wx * 0.065 - wz * 0.05) * 0.5 + 0.5;
        const n2 = Math.sin(wx * 0.13 + wz * 0.11) * 0.5 + 0.5;
        const blend = n1 * 0.65 + n2 * 0.35;
        if (relH <= 0.22) {
            tmp.copy(cWet).lerp(cSand, clamp((relH + 0.25) / 0.47, 0, 1) * 0.45);
        } else if (relH <= 1.32) {
            tmp.copy(cSand).lerp(cLaterite, clamp((relH - 0.72) / 0.6, 0, 1));
        } else {
            tmp.copy(cLaterite).lerp(blend > 0.52 ? cScrub : cScrubDark, 0.35 + blend * 0.5);
        }

        if (
            (wx >= -865 && wx <= -496 && Math.abs(wz - WEST_BRIDGE_Z) < 6.0) ||
            (wz >= -155 && wz <= 215 && Math.abs(wx + 620) < 5.6) ||
            (wz >= -115 && wz <= 185 && Math.abs(wx + 755) < 5.2)
        ) {
            tmp.copy(cRoad);
        }
        cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    tGeo.computeVertexNormals();
    const tMesh = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: makeIslandDetailTexture(48, 48),
        roughness: 0.92,
        metalness: 0.02
    }));
    tMesh.position.set(WEST_ISLAND_CENTER.x, 0, WEST_ISLAND_CENTER.z);
    tMesh.receiveShadow = true;
    wIsl.add(tMesh);

    // Textured asphalt roads with white edge lines, double yellow center divider, and concrete curbs
    const roadCanvas = document.createElement('canvas');
    roadCanvas.width = 512;
    roadCanvas.height = 256;
    const rCtx = roadCanvas.getContext('2d');
    rCtx.fillStyle = '#2d3748';
    rCtx.fillRect(0, 0, 512, 256);
    for (let k = 0; k < 1400; k++) {
        const rxp = (Math.sin(k * 12.9898) * 43758.5453 % 1 + 1) % 1 * 512;
        const ryp = (Math.sin(k * 78.233) * 24634.6345 % 1 + 1) % 1 * 256;
        rCtx.fillStyle = k % 2 === 0 ? 'rgba(15,23,42,0.28)' : 'rgba(203,213,225,0.1)';
        rCtx.fillRect(rxp, ryp, 2, 2);
    }
    rCtx.fillStyle = '#f8fafc';
    rCtx.fillRect(0, 14, 512, 6);
    rCtx.fillRect(0, 236, 512, 6);
    rCtx.fillStyle = '#facc15';
    rCtx.fillRect(0, 120, 512, 5);
    rCtx.fillRect(0, 131, 512, 5);

    const makeWestRoadMat = (repX) => {
        const tex = new THREE.CanvasTexture(roadCanvas);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repX, 1);
        tex.colorSpace = THREE.SRGBColorSpace;
        return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
    };
    const roadCurbMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.82 });

    const addRoad = (x1, z1, x2, z2, w, withCurbs = true) => {
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        const rGrp = new THREE.Group();
        rGrp.position.set((x1 + x2) / 2, 2.13, (z1 + z2) / 2);
        rGrp.rotation.y = -Math.atan2(dz, dx);

        const rm = new THREE.Mesh(
            new THREE.PlaneGeometry(len, w),
            makeWestRoadMat(Math.max(4, Math.round(len / 28)))
        );
        rm.rotation.x = -Math.PI / 2;
        rm.receiveShadow = true;
        rGrp.add(rm);

        if (withCurbs) {
            [-1, 1].forEach((side) => {
                const curb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.2, 0.85), roadCurbMat);
                curb.position.set(0, 0.08, side * (w / 2 + 0.42));
                curb.receiveShadow = true;
                rGrp.add(curb);
            });
        }
        wIsl.add(rGrp);
    };
    addRoad(-860, WEST_BRIDGE_Z, -499, WEST_BRIDGE_Z, 9.4);
    // Split north-south cross roads at WEST_BRIDGE_Z ± 4.7 so road surfaces & lines never overlap/flicker at junctions
    addRoad(-620, -150, -620, WEST_BRIDGE_Z - 4.7, 8.8);
    addRoad(-620, WEST_BRIDGE_Z + 4.7, -620, 210, 8.8);
    addRoad(-755, -110, -755, WEST_BRIDGE_Z - 4.7, 8.2);
    addRoad(-755, WEST_BRIDGE_Z + 4.7, -755, 180, 8.2);

    // Bridge-to-island transition apron & crosswalk stripes at x = -501
    const wApron = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.14, 12.8), roadCurbMat);
    wApron.position.set(-500.5, 2.08, WEST_BRIDGE_Z);
    wApron.receiveShadow = true;
    wIsl.add(wApron);
    const wStripeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc', polygonOffset: true, polygonOffsetFactor: -1 });
    for (let si = -3; si <= 3; si++) {
        const st = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), wStripeMat);
        st.rotation.x = -Math.PI / 2;
        st.position.set(-506, 2.145, WEST_BRIDGE_Z + si * 1.15);
        wIsl.add(st);
    }

    const treePts = [];
    for (let i = 0; i < 280 && treePts.length < 155; i++) {
        const ang = (i * 2.39996) % (Math.PI * 2);
        const rad = 20 + ((i * 31) % 185);
        const tx = WEST_ISLAND_CENTER.x + Math.cos(ang) * rad;
        const tz = WEST_ISLAND_CENTER.z + Math.sin(ang) * rad;
        const ty = getWestIslandTerrainHeight(tx, tz);
        if (ty < 0.9) continue;
        if (Math.abs(tz - WEST_BRIDGE_Z) < 11 || Math.abs(tx + 620) < 10 || Math.abs(tx + 755) < 10) continue;
        if (Math.hypot(tx + 740, tz - 120) < 22 || Math.hypot(tx + 535, tz + 20) < 24 || Math.hypot(tx + 625, tz - 10) < 18 || Math.hypot(tx + 665, tz + 20) < 16 || Math.hypot(tx + 675, tz - 178) < 18) continue;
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
        state.buildings.push({ x, z, hw: w / 2 + 0.3, hd: d / 2 + 0.3, topY: y + h });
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

    // High Climbable Sky Tower in West Island (-665, -20)
    buildWestIslandClimbTower(wIsl, -665, -20);
    addLandmark(-665, -20, '🗼 WEST ISLAND SKY TOWER', '#38bdf8', 'tower', '🗼');

    // Scenic West Island Railway Loop, Station & Moving Train
    buildWestIslandTrain(wIsl);
    addLandmark(-670, -86, '🚂 PASCHIM RAIL STATION', '#dc2626', 'station', '🚂');

    // High Modern Skyscraper in West Island (-675, 178)
    buildWestIslandSkyscraper(wIsl, -675, 178);
    addLandmark(-675, 178, '🏢 PASCHIM SKYLINE TOWER', '#0ea5e9', 'skyscraper', '🏢');

    wIsl.add(detailGrp);
    city.add(wIsl);
}

function buildWestIslandClimbTower(parent, tx, tz) {
    const { mats } = engine;
    state.towerSurfaces = [];
    state.towerWalls = [];
    const baseY = getWestIslandTerrainHeight(tx, tz);
    const towerH = 28.0;

    const towerGrp = new THREE.Group();
    towerGrp.position.set(tx, baseY, tz);

    const steelMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.38, metalness: 0.25 });
    const accentMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.42, metalness: 0.2 });
    const navyMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.45, metalness: 0.35 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65, metalness: 0.15 });
    const stairMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.72 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, metalness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.36, roughness: 0.12 });
    const glowMat = new THREE.MeshBasicMaterial({ color: '#fde047' });

    // Concrete foundation pad
    const pad = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.35, 12.6), mats.concrete);
    pad.position.y = 0.12;
    towerGrp.add(pad);

    // Central structural core pillar with saffron/navy architectural bands
    const core = new THREE.Mesh(new THREE.BoxGeometry(4.0, towerH, 4.0), steelMat);
    core.position.y = towerH / 2;
    core.castShadow = true;
    core.receiveShadow = true;
    towerGrp.add(core);
    [7, 14, 21, 26.8].forEach((by, bi) => {
        const band = new THREE.Mesh(new THREE.BoxGeometry(4.18, 0.75, 4.18), bi % 2 === 0 ? accentMat : navyMat);
        band.position.y = by;
        towerGrp.add(band);
    });
    state.buildings.push({ x: tx, z: tz, hw: 2.05, hd: 2.05, topY: baseY + towerH });

    // 4 outer corner support columns
    [[-5.2, -5.2], [5.2, -5.2], [-5.2, 5.2], [5.2, 5.2]].forEach(([cx, cz]) => {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, towerH, 0.55), navyMat);
        col.position.set(cx, towerH / 2, cz);
        col.castShadow = true;
        towerGrp.add(col);
    });

    // 8 wraparound stair flights (2 full turns, 3.5m rise per flight = 28m total)
    const addWalkableRect = (lx0, lx1, lz0, lz1, y0, y1 = y0, axis = null, dir = 1) => {
        state.towerSurfaces.push({
            minX: tx + Math.min(lx0, lx1),
            maxX: tx + Math.max(lx0, lx1),
            minZ: tz + Math.min(lz0, lz1),
            maxZ: tz + Math.max(lz0, lz1),
            y0,
            y1,
            axis,
            dir
        });
    };

    const addLanding = (cx, cz, w, d, y) => {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.32, d), deckMat);
        slab.position.set(cx, y - 0.16, cz);
        slab.receiveShadow = true;
        slab.castShadow = true;
        towerGrp.add(slab);
        addWalkableRect(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, baseY + y);
    };

    const addStairFlight = (x0, z0, x1, z1, y0, y1, width = 3.0) => {
        const dx = x1 - x0;
        const dz = z1 - z0;
        const horizLen = Math.hypot(dx, dz);
        const rise = y1 - y0;
        const slopeLen = Math.hypot(horizLen, rise);
        const pitch = Math.atan2(rise, horizLen);
        const yaw = Math.atan2(dx, dz);

        const rampGrp = new THREE.Group();
        rampGrp.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        rampGrp.rotation.order = 'YXZ';
        rampGrp.rotation.y = yaw;
        rampGrp.rotation.x = -pitch;

        const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.24, slopeLen), stairMat);
        deck.position.y = -0.12;
        deck.castShadow = true;
        deck.receiveShadow = true;
        rampGrp.add(deck);

        // Visual stair treads
        const numSteps = 10;
        for (let s = 0; s < numSteps; s++) {
            const st = (s + 0.5) / numSteps - 0.5;
            const tread = new THREE.Mesh(new THREE.BoxGeometry(width - 0.15, 0.1, 0.32), railMat);
            tread.position.set(0, 0.04, st * slopeLen);
            rampGrp.add(tread);
        }

        // Outer guardrail along the outside edge of the flight
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, slopeLen), railMat);
        rail.position.set(-width / 2 + 0.08, 0.45, 0);
        rampGrp.add(rail);

        towerGrp.add(rampGrp);

        if (Math.abs(dx) >= Math.abs(dz)) {
            addWalkableRect(
                Math.min(x0, x1), Math.max(x0, x1),
                z0 - width / 2, z0 + width / 2,
                baseY + y0, baseY + y1, 'x', dx >= 0 ? 1 : -1
            );
        } else {
            addWalkableRect(
                x0 - width / 2, x0 + width / 2,
                Math.min(z0, z1), Math.max(z0, z1),
                baseY + y0, baseY + y1, 'z', dz >= 0 ? 1 : -1
            );
        }
    };

    // Build 2 full spirals around the 4m core (flight path at radius 3.6m from center)
    const r = 3.6;
    const corners = [
        [-r, r],  // SW
        [r, r],   // SE
        [r, -r],  // NE
        [-r, -r]  // NW
    ];
    for (let f = 0; f < 8; f++) {
        const y0 = f * 3.5;
        const y1 = (f + 1) * 3.5;
        const [x0, z0] = corners[f % 4];
        const [x1, z1] = (f === 7) ? [-r, 2.2] : corners[(f + 1) % 4];
        if (f > 0) addLanding(x0, z0, 3.4, 3.4, y0);
        // Short entry apron on ground at f === 0 so player steps easily onto first stair
        if (f === 0) addLanding(x0 - 1.2, z0 + 1.2, 4.2, 4.2, 0.18);
        addStairFlight(x0, z0, x1, z1, y0, y1, 3.0);
    }

    // Top Observation Deck (+28m) split around the NW/W stairwell opening so player never clips through the floor
    const addDeckPart = (x0, x1, z0, z1) => {
        const w = x1 - x0;
        const d = z1 - z0;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), deckMat);
        slab.position.set((x0 + x1) / 2, towerH - 0.25, (z0 + z1) / 2);
        slab.castShadow = true;
        slab.receiveShadow = true;
        towerGrp.add(slab);
        addWalkableRect(x0, x1, z0, z1, baseY + towerH);
    };
    addDeckPart(-2.0, 5.7, -5.7, 5.7);   // Main East & Center deck
    addDeckPart(-5.7, -2.0, 2.2, 5.7);   // SW stair arrival deck
    addDeckPart(-5.7, -2.0, -5.7, -3.6); // NW corner deck

    const deckFascia = new THREE.Mesh(new THREE.BoxGeometry(11.65, 0.28, 11.65), accentMat);
    deckFascia.position.y = towerH - 0.14;
    const deckRing = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.4, 28), new THREE.MeshBasicMaterial({ color: '#ea580c', side: THREE.DoubleSide }));
    deckRing.rotation.x = -Math.PI / 2;
    deckRing.position.set(1.8, towerH + 0.03, 0);
    const deckCenter = new THREE.Mesh(new THREE.CircleGeometry(2.5, 24), new THREE.MeshBasicMaterial({ color: '#1e3a8a', side: THREE.DoubleSide }));
    deckCenter.rotation.x = -Math.PI / 2;
    deckCenter.position.set(1.8, towerH + 0.025, 0);
    towerGrp.add(deckFascia, deckRing, deckCenter);

    // Stairwell safety railings on the top deck (open at z = +2.2 where stairs arrive)
    const swRailE = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 5.8), railMat);
    swRailE.position.set(-2.0, towerH + 0.52, -0.7);
    const swRailN = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.05, 0.14), railMat);
    swRailN.position.set(-3.65, towerH + 0.52, -3.6);
    towerGrp.add(swRailE, swRailN);
    state.towerWalls.push(
        { minX: tx - 2.1, maxX: tx - 1.9, minZ: tz - 3.6, maxZ: tz + 2.2, minY: baseY + towerH - 0.5, maxY: baseY + towerH + 1.3 },
        { minX: tx - 5.3, maxX: tx - 2.0, minZ: tz - 3.7, maxZ: tz - 3.5, minY: baseY + towerH - 0.5, maxY: baseY + towerH + 1.3 }
    );

    // Glass & gold safety parapet + corner lantern bollards around top deck (with solid wall colliders)
    [
        [0, -5.55, 11.2, 0.16],
        [0, 5.55, 11.2, 0.16],
        [-5.55, 0, 0.16, 11.2],
        [5.55, 0, 0.16, 11.2]
    ].forEach(([rx, rz, rw, rd]) => {
        const glass = new THREE.Mesh(new THREE.BoxGeometry(rw, 1.05, rd), glassMat);
        glass.position.set(rx, towerH + 0.52, rz);
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.08, 0.12, rd + 0.08), railMat);
        topRail.position.set(rx, towerH + 1.08, rz);
        towerGrp.add(glass, topRail);
        state.towerWalls.push({
            minX: tx + rx - rw / 2 - 0.1,
            maxX: tx + rx + rw / 2 + 0.1,
            minZ: tz + rz - rd / 2 - 0.1,
            maxZ: tz + rz + rd / 2 + 0.1,
            minY: baseY + towerH - 0.5,
            maxY: baseY + towerH + 1.2
        });
    });
    [[-5.35, -5.35], [5.35, -5.35], [-5.35, 5.35], [5.35, 5.35]].forEach(([lx, lz]) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.35, 8), navyMat);
        post.position.set(lx, towerH + 0.68, lz);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), glowMat);
        lamp.position.set(lx, towerH + 1.48, lz);
        towerGrp.add(post, lamp);
    });

    // Open-air Observation Pavilion Canopy supported by 4 corner pillars
    [[-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2], [4.2, 4.2]].forEach(([px, pz]) => {
        const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.2, 8), steelMat);
        pCol.position.set(px, towerH + 2.1, pz);
        pCol.castShadow = true;
        towerGrp.add(pCol);
    });
    const canopyLower = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.35, 9.6), navyMat);
    canopyLower.position.y = towerH + 4.35;
    canopyLower.castShadow = true;
    const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(9.85, 0.18, 9.85), railMat);
    canopyTrim.position.y = towerH + 4.25;
    const canopyCap = new THREE.Mesh(new THREE.ConeGeometry(6.8, 2.2, 4), accentMat);
    canopyCap.rotation.y = Math.PI / 4;
    canopyCap.position.y = towerH + 5.6;
    canopyCap.castShadow = true;
    const crownDome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), railMat);
    crownDome.position.y = towerH + 6.55;
    towerGrp.add(canopyLower, canopyTrim, canopyCap, crownDome);

    // Stripped broadcast spire mast + glowing halo + red aviation beacon
    const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 4.5, 8), steelMat);
    spireBase.position.set(0, towerH + 8.8, 0);
    const spireTop = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 4.5, 8), accentMat);
    spireTop.position.set(0, towerH + 13.3, 0);
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.09, 8, 20), glowMat);
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.set(0, towerH + 11.0, 0);
    const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#ef4444' })
    );
    beacon.position.set(0, towerH + 15.75, 0);
    towerGrp.add(spireBase, spireTop, haloRing, beacon);

    parent.add(towerGrp);
    state.westTower = {
        x: tx,
        z: tz,
        baseY,
        topY: baseY + towerH + 6.5,
        fireTimer: 0,
        _fxCd: 0
    };
}

export function triggerWestTowerBlast(impX, impY, impZ) {
    const tw = state.westTower;
    if (!tw) return;
    const { scene } = engine;
    const bx = impX ?? tw.x;
    const by = impY ?? (tw.baseY + 18);
    const bz = impZ ?? tw.z;

    if (tw.fireTimer <= 12.0) {
        sfx.explosion();
        sfx.crash(true);
        state.shake = Math.max(state.shake, 0.95);
        addHeat(35);
        setNews('BREAKING: Aircraft slams into West Island Sky Tower — massive fire & blast reported!');
        showToast('🗼💥 SKY TOWER BLAST & FIRE!', '#ef4444');
        spawnComicPopup(tw.x, tw.baseY + 22, tw.z, '💥 TOWER BLAST!', '#ef4444');

        // Blast at impact point & across tower tiers
        spawnBurst(bx, by, bz, '#fef08a', 14, 15, 0.5);
        spawnBurst(bx, by, bz, '#f97316', 20, 15, 0.75);
        spawnBurst(bx, by, bz, '#ef4444', 14, 13, 0.7);
        [8, 16, 24, 29].forEach((hy) => {
            spawnBurst(tw.x + rand(-3, 3), tw.baseY + hy, tw.z + rand(-3, 3), '#f97316', 6, 10, 0.65);
            spawnBurst(tw.x + rand(-3, 3), tw.baseY + hy + 1, tw.z + rand(-3, 3), '#334155', 6, 8, 0.9);
        });

        if (shockwaves.length < 4) {
            const swMesh = new THREE.Mesh(
                new THREE.SphereGeometry(1.0, 10, 8),
                new THREE.MeshBasicMaterial({ color: '#ff7a18', transparent: true, opacity: 0.75, depthWrite: false })
            );
            swMesh.position.set(bx, by, bz);
            scene.add(swMesh);
            shockwaves.push({ mesh: swMesh, age: 0, maxAge: 0.45, maxRadius: 14.0 });
        }
    }
    tw.fireTimer = 14.0;
    tw._fxCd = 0;
}

export function updateWestTowerFire(dt) {
    const tw = state.westTower;
    if (!tw || tw.fireTimer <= 0) return;
    tw.fireTimer = Math.max(0, tw.fireTimer - dt);
    tw._fxCd -= dt;
    if (tw._fxCd <= 0) {
        tw._fxCd = 0.09;
        [10, 19, 28].forEach((hy) => {
            spawnBurst(tw.x + rand(-4, 4), tw.baseY + hy, tw.z + rand(-4, 4), '#f97316', 3, 6, 0.55);
            spawnBurst(tw.x + rand(-4, 4), tw.baseY + hy + 0.8, tw.z + rand(-4, 4), '#ef4444', 2, 5, 0.45);
            spawnBurst(tw.x + rand(-4, 4), tw.baseY + hy + 1.8, tw.z + rand(-4, 4), '#334155', 3, 5, 0.9);
        });
    }
}

function buildWestIslandSkyscraper(parent, sx, sz) {
    const { mats } = engine;
    const baseY = getWestIslandTerrainHeight(sx, sz);

    // Procedural glass curtain-wall facade texture
    const fc = document.createElement('canvas');
    fc.width = 256;
    fc.height = 512;
    const fg = fc.getContext('2d');
    fg.fillStyle = '#0f172a';
    fg.fillRect(0, 0, 256, 512);
    const cols = 8;
    const rows = 16;
    const cellW = 256 / cols;
    const cellH = 512 / rows;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const lit = ((r * 7 + c * 13) % 11) < 4;
            fg.fillStyle = lit ? '#bae6fd' : ((r + c) % 3 === 0 ? '#0369a1' : '#0284c7');
            fg.fillRect(c * cellW + 4, r * cellH + 5, cellW - 8, cellH - 10);
        }
    }
    const glassTex = new THREE.CanvasTexture(fc);
    glassTex.wrapS = glassTex.wrapT = THREE.RepeatWrapping;
    glassTex.colorSpace = THREE.SRGBColorSpace;

    const glassWallMat = new THREE.MeshStandardMaterial({
        map: glassTex,
        roughness: 0.22,
        metalness: 0.55
    });
    const steelTrimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.65 });
    const podiumMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.55, metalness: 0.15 });
    const goldTrimMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.3, metalness: 0.5 });
    const cyanGlowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });

    const bGrp = new THREE.Group();
    bGrp.position.set(sx, baseY, sz);

    // Podium lobby base (18m x 7m x 18m)
    const podium = new THREE.Mesh(new THREE.BoxGeometry(18, 7, 18), podiumMat);
    podium.position.y = 3.5;
    podium.castShadow = true;
    podium.receiveShadow = true;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.35, 3.2), goldTrimMat);
    canopy.position.set(0, 4.2, -9.8);
    const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.8, 0.3), cyanGlowMat);
    lobbyGlass.position.set(0, 2.0, -9.02);
    bGrp.add(podium, canopy, lobbyGlass);

    // Main lower shaft (14m x 26m x 14m) -> y: 7..33
    const shaft1 = new THREE.Mesh(new THREE.BoxGeometry(14, 26, 14), glassWallMat);
    shaft1.position.y = 20;
    shaft1.castShadow = true;
    shaft1.receiveShadow = true;
    const belt1 = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.65, 14.5), steelTrimMat);
    belt1.position.y = 33;
    bGrp.add(shaft1, belt1);

    // Upper setback tower (11m x 16m x 11m) -> y: 33..49
    const shaft2 = new THREE.Mesh(new THREE.BoxGeometry(11, 16, 11), glassWallMat);
    shaft2.position.y = 41;
    shaft2.castShadow = true;
    shaft2.receiveShadow = true;
    const belt2 = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.6, 11.5), cyanGlowMat);
    belt2.position.y = 49;
    bGrp.add(shaft2, belt2);

    // Penthouse crown (8.6m x 5.5m x 8.6m) -> y: 49..54.5
    const crown = new THREE.Mesh(new THREE.BoxGeometry(8.6, 5.5, 8.6), steelTrimMat);
    crown.position.y = 51.75;
    crown.castShadow = true;
    bGrp.add(crown);

    // Wide cantilevered Rooftop Helipad Deck (radius 7.2m, top at y = 55.1)
    const padBase = new THREE.Mesh(new THREE.CylinderGeometry(7.3, 6.4, 0.7, 16), steelTrimMat);
    padBase.position.y = 54.75;
    padBase.receiveShadow = true;
    const padSurface = new THREE.Mesh(
        new THREE.CylinderGeometry(6.8, 6.8, 0.08, 24),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 })
    );
    padSurface.position.y = 55.12;
    padSurface.receiveShadow = true;
    const padRim = new THREE.Mesh(
        new THREE.RingGeometry(5.5, 6.1, 32),
        new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );
    padRim.rotation.x = -Math.PI / 2;
    padRim.position.y = 55.17;
    bGrp.add(padBase, padSurface, padRim);

    // Bold "H" helipad marking in the center
    const hMat = new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide });
    [-1.45, 1.45].forEach((hx) => {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 4.6), hMat);
        bar.rotation.x = -Math.PI / 2;
        bar.position.set(hx, 55.175, 0);
        bGrp.add(bar);
    });
    const hCross = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.75), hMat);
    hCross.rotation.x = -Math.PI / 2;
    hCross.position.set(0, 55.175, 0);
    bGrp.add(hCross);

    // 8 perimeter helipad approach lights
    const padLightMat = new THREE.MeshBasicMaterial({ color: '#4ade80' });
    for (let li = 0; li < 8; li++) {
        const ang = (li / 8) * Math.PI * 2;
        const lt = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), padLightMat);
        lt.position.set(Math.cos(ang) * 6.55, 55.22, Math.sin(ang) * 6.55);
        bGrp.add(lt);
    }

    // Twin rear-corner aviation beacons clear of the landing zone
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    [-4.8, 4.8].forEach((ox) => {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 4.8, 8), mats.concrete);
        spire.position.set(ox, 57.5, 5.2);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), beaconMat);
        beacon.position.set(ox, 60.0, 5.2);
        bGrp.add(spire, beacon);
    });

    parent.add(bGrp);

    // Perimeter boundary compound around the skyscraper (36m x 36m courtyard with north entrance gate)
    const compoundGrp = new THREE.Group();
    compoundGrp.position.set(sx, baseY, sz);
    const plazaMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 });
    const driveMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.82 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.75 });
    const copingMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.4 });
    const gateLightMat = new THREE.MeshBasicMaterial({ color: '#fde047' });

    const plaza = new THREE.Mesh(new THREE.BoxGeometry(36, 0.14, 36), plazaMat);
    plaza.position.y = 0.04;
    plaza.receiveShadow = true;
    const driveApron = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.16, 9.5), driveMat);
    driveApron.position.set(0, 0.05, -13.6);
    driveApron.receiveShadow = true;
    compoundGrp.add(plaza, driveApron);

    const addCompoundWall = (wx, wz, lenX, lenZ) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(lenX, 2.3, lenZ), wallMat);
        wall.position.set(wx, 1.15, wz);
        wall.castShadow = true;
        wall.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(lenX + 0.16, 0.22, lenZ + 0.16), copingMat);
        cap.position.set(wx, 2.4, wz);
        compoundGrp.add(wall, cap);
    };
    addCompoundWall(18, 0, 0.65, 36.6);   // East wall
    addCompoundWall(-18, 0, 0.65, 36.6);  // West wall
    addCompoundWall(0, 18, 36.6, 0.65);   // South wall
    addCompoundWall(-11.2, -18, 14.2, 0.65); // North-West wall
    addCompoundWall(11.2, -18, 14.2, 0.65);  // North-East wall

    // Corner & entrance gate pillars
    const pillarPts = [
        [-18, -18], [18, -18], [-18, 18], [18, 18],
        [-4.2, -18], [4.2, -18]
    ];
    pillarPts.forEach(([px, pz], idx) => {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.9, 1.15), wallMat);
        pil.position.set(px, 1.45, pz);
        pil.castShadow = true;
        const pCap = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.24, 1.35), copingMat);
        pCap.position.set(px, 3.0, pz);
        compoundGrp.add(pil, pCap);
        if (idx >= 4) {
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), gateLightMat);
            lamp.position.set(px, 3.32, pz);
            compoundGrp.add(lamp);
        }
    });

    // Security guard cabin inside north gate
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.5, 2.2), steelTrimMat);
    cabin.position.set(-6.2, 1.25, -14.8);
    cabin.castShadow = true;
    const cabinWin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.12), cyanGlowMat);
    cabinWin.position.set(-6.2, 1.55, -13.68);
    const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 2.6), podiumMat);
    cabinRoof.position.set(-6.2, 2.6, -14.8);
    compoundGrp.add(cabin, cabinWin, cabinRoof);

    parent.add(compoundGrp);
    state.buildings.push(
        { x: sx + 18, z: sz, hw: 0.55, hd: 18.4, topY: baseY + 2.6 },
        { x: sx - 18, z: sz, hw: 0.55, hd: 18.4, topY: baseY + 2.6 },
        { x: sx, z: sz + 18, hw: 18.4, hd: 0.55, topY: baseY + 2.6 },
        { x: sx - 11.2, z: sz - 18, hw: 7.2, hd: 0.55, topY: baseY + 2.6 },
        { x: sx + 11.2, z: sz - 18, hw: 7.2, hd: 0.55, topY: baseY + 2.6 },
        { x: sx - 6.2, z: sz - 14.8, hw: 1.2, hd: 1.2, topY: baseY + 2.7 }
    );

    const skCollider = { x: sx, z: sz, hw: 9.2, hd: 9.2, topY: baseY + 54.5, isWestSkyscraper: true };
    state.buildings.push(skCollider);
    // Register rooftop helipad as a walkable & landable surface
    if (!state.towerSurfaces) state.towerSurfaces = [];
    const helipadSurf = {
        minX: sx - 6.8,
        maxX: sx + 6.8,
        minZ: sz - 6.8,
        maxZ: sz + 6.8,
        y0: baseY + 55.16,
        y1: baseY + 55.16,
        axis: null,
        dir: 1
    };
    state.towerSurfaces.push(helipadSurf);

    // Collapsed rubble pile (hidden until skyscraper is destroyed)
    const rubbleGroup = new THREE.Group();
    rubbleGroup.position.set(sx, baseY, sz);
    const rubMatA = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.92, flatShading: true });
    const rubMatB = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85, flatShading: true });
    for (let ri = 0; ri < 22; ri++) {
        const ang = (ri / 22) * Math.PI * 2;
        const dist = (ri % 4) * 2.4;
        const size = 1.4 + (ri % 3) * 0.9;
        const chunk = new THREE.Mesh(
            new THREE.DodecahedronGeometry(size, 0),
            ri % 2 === 0 ? rubMatA : rubMatB
        );
        chunk.position.set(Math.cos(ang) * dist, size * 0.45, Math.sin(ang) * dist);
        chunk.rotation.set(ri * 0.7, ri * 1.1, ri * 0.5);
        chunk.scale.set(1.3, 0.7, 1.1);
        rubbleGroup.add(chunk);
    }
    rubbleGroup.visible = false;
    parent.add(rubbleGroup);

    state.westSkyscraper = {
        group: bGrp,
        rubbleGroup,
        collider: skCollider,
        helipadSurface: helipadSurf,
        x: sx,
        z: sz,
        baseY,
        collapsing: false,
        destroyed: false,
        brokenApart: false,
        collapseTimer: 0,
        collapseDuration: 6.5,
        blastStage: 0,
        charred: false,
        debris: [],
        fallingPieces: [],
        rebuildTimer: 0,
        tiltAxisX: 0,
        tiltAxisZ: 0,
        _fxCd: 0
    };
}

let _skCharredMat = null;
let _skDebrisGeo = null;
let _skDebrisMats = null;
let _skChunkGeo = null;
let _skPadChunkGeo = null;

function spawnSkyscraperFallingPieces(sk) {
    const { scene } = engine;
    if (!sk || sk.brokenApart) return;
    sk.brokenApart = true;
    sk.group.visible = false;
    if (sk.rubbleGroup) sk.rubbleGroup.visible = true;

    if (!_skCharredMat) _skCharredMat = new THREE.MeshLambertMaterial({ color: '#111827' });
    if (!_skChunkGeo) _skChunkGeo = new THREE.BoxGeometry(1, 1, 1);
    if (!_skPadChunkGeo) _skPadChunkGeo = new THREE.CylinderGeometry(6.8, 6.8, 0.9, 12);

    const chunkMats = [
        _skCharredMat,
        new THREE.MeshLambertMaterial({ color: '#1e293b' }),
        new THREE.MeshLambertMaterial({ color: '#0f172a' }),
        new THREE.MeshLambertMaterial({ color: '#334155' })
    ];

    // Break the skyscraper into large structural chunks across its full height (y: 4..55)
    const tiers = [
        { y: 4.5, count: 4, spread: 5.5, sx: 6.2, sy: 4.5, sz: 6.2, spdMin: 4, spdMax: 10 },
        { y: 13.0, count: 4, spread: 4.8, sx: 5.8, sy: 6.5, sz: 5.8, spdMin: 5, spdMax: 13 },
        { y: 23.0, count: 4, spread: 4.5, sx: 5.5, sy: 6.5, sz: 5.5, spdMin: 6, spdMax: 15 },
        { y: 34.0, count: 4, spread: 4.0, sx: 4.8, sy: 5.8, sz: 4.8, spdMin: 7, spdMax: 16 },
        { y: 44.5, count: 4, spread: 3.4, sx: 4.4, sy: 5.2, sz: 4.4, spdMin: 8, spdMax: 18 },
        { y: 51.5, count: 3, spread: 2.5, sx: 4.2, sy: 4.0, sz: 4.2, spdMin: 8, spdMax: 17 }
    ];

    let idx = 0;
    for (const tier of tiers) {
        for (let i = 0; i < tier.count; i++) {
            const ang = (i / tier.count) * Math.PI * 2 + rand(-0.35, 0.35);
            const dist = rand(1.5, tier.spread);
            const sx = tier.sx * rand(0.8, 1.15);
            const sy = tier.sy * rand(0.8, 1.15);
            const sz = tier.sz * rand(0.8, 1.15);
            const m = new THREE.Mesh(_skChunkGeo, chunkMats[idx % chunkMats.length]);
            m.scale.set(sx, sy, sz);
            m.position.set(
                sk.x + Math.cos(ang) * dist,
                sk.baseY + tier.y + rand(-1.5, 1.5),
                sk.z + Math.sin(ang) * dist
            );
            m.castShadow = true;
            m.receiveShadow = true;
            scene.add(m);
            const spd = rand(tier.spdMin, tier.spdMax);
            sk.fallingPieces.push({
                mesh: m,
                halfH: Math.max(1.2, Math.min(sx, sy, sz) * 0.45),
                vx: Math.cos(ang) * spd,
                vy: rand(-2, 7),
                vz: Math.sin(ang) * spd,
                rotVx: rand(-2.8, 2.8),
                rotVy: rand(-2.8, 2.8),
                rotVz: rand(-2.8, 2.8),
                settled: false
            });
            idx++;
        }
    }

    // Rooftop helipad slab falls as its own big piece
    const padAng = rand(0, Math.PI * 2);
    const padMesh = new THREE.Mesh(_skPadChunkGeo, _skCharredMat);
    padMesh.position.set(sk.x, sk.baseY + 54.8, sk.z);
    padMesh.castShadow = true;
    padMesh.receiveShadow = true;
    scene.add(padMesh);
    sk.fallingPieces.push({
        mesh: padMesh,
        halfH: 0.7,
        vx: Math.cos(padAng) * rand(6, 12),
        vy: rand(3, 8),
        vz: Math.sin(padAng) * rand(6, 12),
        rotVx: rand(-1.8, 1.8),
        rotVy: rand(-1.5, 1.5),
        rotVz: rand(-1.8, 1.8),
        settled: false
    });
}

function spawnSkyscraperBlastDebris(sk, originY, count = 14) {
    const { scene } = engine;
    if (!sk) return;
    if (!_skDebrisGeo) _skDebrisGeo = new THREE.BoxGeometry(1.0, 0.55, 1.1);
    if (!_skDebrisMats) {
        _skDebrisMats = [
            new THREE.MeshLambertMaterial({ color: '#111827' }),
            new THREE.MeshLambertMaterial({ color: '#1f2937' }),
            new THREE.MeshLambertMaterial({ color: '#38bdf8' }),
            new THREE.MeshLambertMaterial({ color: '#334155' })
        ];
    }
    for (let i = 0; i < count; i++) {
        if (sk.debris.length >= 48) break;
        const ang = rand(0, Math.PI * 2);
        const spd = rand(10, 26);
        const m = new THREE.Mesh(_skDebrisGeo, _skDebrisMats[i % _skDebrisMats.length]);
        const sc = rand(0.7, 1.9);
        m.scale.set(sc * rand(0.8, 1.4), sc * rand(0.5, 1.1), sc * rand(0.8, 1.5));
        m.position.set(sk.x + Math.cos(ang) * rand(3, 8), originY + rand(-3, 4), sk.z + Math.sin(ang) * rand(3, 8));
        scene.add(m);
        sk.debris.push({
            mesh: m,
            vx: Math.cos(ang) * spd,
            vy: rand(7, 21),
            vz: Math.sin(ang) * spd,
            rotVx: rand(-7, 7),
            rotVy: rand(-7, 7),
            rotVz: rand(-7, 7),
            settled: false
        });
    }
}

export function triggerSkyscraperCollapse(impX, impZ) {
    const sk = state.westSkyscraper;
    if (!sk || sk.collapsing || sk.destroyed) return;
    const { scene } = engine;
    sk.collapsing = true;
    sk.brokenApart = false;
    sk.collapseTimer = 0;
    sk.blastStage = 0;
    sk.charred = false;
    sk._fxCd = 0;
    if (sk.collider) sk.collider.disabled = true;
    if (sk.helipadSurface) {
        sk.helipadSurface.minX = 99999;
        sk.helipadSurface.maxX = -99999;
    }

    const dx = sk.x - (impX ?? sk.x);
    const dz = sk.z - (impZ ?? sk.z - 1);
    const len = Math.hypot(dx, dz) || 1;
    sk.tiltAxisX = dz / len;
    sk.tiltAxisZ = -dx / len;

    // Turn skyscraper charred black & throw initial blast debris
    if (!_skCharredMat) _skCharredMat = new THREE.MeshLambertMaterial({ color: '#111827' });
    sk.group.traverse((child) => {
        if (child.isMesh) {
            if (!child.userData.origMaterial) child.userData.origMaterial = child.material;
            child.material = _skCharredMat;
        }
    });
    sk.charred = true;
    spawnSkyscraperBlastDebris(sk, sk.baseY + 28, 18);

    if (shockwaves.length < 4) {
        const swMesh = new THREE.Mesh(
            new THREE.SphereGeometry(1.0, 12, 10),
            new THREE.MeshBasicMaterial({ color: '#ff7a18', transparent: true, opacity: 0.78, depthWrite: false })
        );
        swMesh.position.set(sk.x, sk.baseY + 26, sk.z);
        scene.add(swMesh);
        shockwaves.push({ mesh: swMesh, age: 0, maxAge: 0.55, maxRadius: 24.0 });
    }

    sfx.explosion();
    sfx.crash(true);
    state.shake = Math.max(state.shake, 0.95);
    addHeat(45);
    setNews('BREAKING: Paschim Skyline Tower blasted, charred black and shattering into pieces!');
    showToast('🏢🔥 SKYSCRAPER BLAST & SHATTER!', '#ef4444');
    spawnComicPopup(sk.x, sk.baseY + 28, sk.z, '🏢💥 BLAST!', '#ef4444');
}

function updateSkyscraperPiecePhysics(list, dt, gravity, bounceFactor, velDamp, rotDamp, burstColor) {
    if (!list || !list.length) return;
    for (let i = 0; i < list.length; i++) {
        const d = list[i];
        if (d.settled) continue;
        const m = d.mesh;
        const gy = Math.max(RIVER_WATER_Y + 0.1, getWestIslandTerrainHeight(m.position.x, m.position.z)) + (d.halfH ?? 0.25);
        d.vy -= gravity * dt;
        m.position.x += d.vx * dt;
        m.position.z += d.vz * dt;
        m.position.y += d.vy * dt;
        m.rotation.x += d.rotVx * dt;
        m.rotation.y += d.rotVy * dt;
        m.rotation.z += d.rotVz * dt;
        if (m.position.y <= gy) {
            m.position.y = gy;
            if (Math.abs(d.vy) > 3.5) {
                d.vy = -d.vy * bounceFactor;
                d.vx *= velDamp;
                d.vz *= velDamp;
                d.rotVx *= rotDamp;
                d.rotVy *= rotDamp;
                d.rotVz *= rotDamp;
                spawnBurst(m.position.x, gy + 0.3, m.position.z, burstColor, 4, 6, 0.38);
            } else {
                d.vx = 0; d.vy = 0; d.vz = 0;
                d.settled = true;
            }
        }
    }
}

function rebuildWestSkyscraper(sk) {
    const { scene } = engine;
    if (!sk) return;

    for (const list of [sk.debris, sk.fallingPieces]) {
        if (!list) continue;
        for (const item of list) {
            if (item.mesh && item.mesh.parent) scene.remove(item.mesh);
        }
    }
    sk.debris = [];
    sk.fallingPieces = [];

    if (sk.rubbleGroup) sk.rubbleGroup.visible = false;
    sk.group.position.set(sk.x, sk.baseY, sk.z);
    sk.group.rotation.set(0, 0, 0);
    sk.group.traverse((child) => {
        if (child.isMesh && child.userData.origMaterial) {
            child.material = child.userData.origMaterial;
        }
    });
    sk.group.visible = true;

    if (sk.collider) sk.collider.disabled = false;
    if (sk.helipadSurface) {
        sk.helipadSurface.minX = sk.x - 6.8;
        sk.helipadSurface.maxX = sk.x + 6.8;
        sk.helipadSurface.minZ = sk.z - 6.8;
        sk.helipadSurface.maxZ = sk.z + 6.8;
    }

    sk.collapsing = false;
    sk.destroyed = false;
    sk.brokenApart = false;
    sk.charred = false;
    sk.collapseTimer = 0;
    sk.blastStage = 0;
    sk.rebuildTimer = 0;
    setNews('BREAKING: Paschim Skyline Tower has been rebuilt on West Island!');
}

export function updateWestSkyscraper(dt) {
    const sk = state.westSkyscraper;
    if (!sk) return;

    // Update flying blast debris & falling structural pieces even after collapse finishes
    updateSkyscraperPiecePhysics(sk.debris, dt, 24, 0.32, 0.65, 0.7, '#475569');
    updateSkyscraperPiecePhysics(sk.fallingPieces, dt, 22, 0.22, 0.42, 0.35, '#1f2937');

    // Rebuild skyscraper after some time once the player leaves West Island
    if (sk.destroyed) {
        sk.rebuildTimer += dt;
        if (sk.rebuildTimer >= 25) {
            const p = state.player;
            const px = p?.aircraft ? p.aircraft.x : (p?.vehicle ? p.vehicle.x : (p?.x ?? 0));
            const pz = p?.aircraft ? p.aircraft.z : (p?.vehicle ? p.vehicle.z : (p?.z ?? 0));
            const distFromIsland = Math.hypot(px - WEST_ISLAND_CENTER.x, pz - WEST_ISLAND_CENTER.z);
            if (distFromIsland > 210 || px > -420) {
                rebuildWestSkyscraper(sk);
            }
        }
        return;
    }

    if (!sk.collapsing) return;

    sk.collapseTimer += dt;
    const t = clamp(sk.collapseTimer / sk.collapseDuration, 0, 1);

    // Keep intact group above ground (no sinking into the earth) while shaking & burning,
    // then shatter into falling pieces at 1.8s
    if (!sk.brokenApart) {
        sk.group.position.y = sk.baseY;
        sk.group.position.x = sk.x + Math.sin(sk.collapseTimer * 26) * 0.45;
        sk.group.position.z = sk.z + Math.cos(sk.collapseTimer * 22) * 0.45;
        if (sk.collapseTimer >= 1.8) {
            spawnSkyscraperFallingPieces(sk);
            sfx.explosion();
            state.shake = Math.max(state.shake, 0.95);
            spawnSkyscraperBlastDebris(sk, sk.baseY + 24, 14);
            spawnBurst(sk.x, sk.baseY + 26, sk.z, '#fef08a', 18, 18, 0.7);
            spawnBurst(sk.x, sk.baseY + 24, sk.z, '#f97316', 24, 18, 0.95);
        }
    }

    // Staggered blasts during collapse (throwing more debris & fire)
    const blastTimes = [0.6, 1.4, 2.5, 3.8];
    if (sk.blastStage < blastTimes.length && sk.collapseTimer >= blastTimes[sk.blastStage]) {
        const by = sk.baseY + 12 + sk.blastStage * 10;
        sk.blastStage++;
        sfx.explosion();
        state.shake = Math.max(state.shake, 0.78);
        spawnSkyscraperBlastDebris(sk, by, 7);
        spawnBurst(sk.x + rand(-4, 4), by, sk.z + rand(-4, 4), '#fef08a', 12, 14, 0.55);
        spawnBurst(sk.x + rand(-5, 5), by + 1, sk.z + rand(-5, 5), '#f97316', 16, 14, 0.8);
        spawnBurst(sk.x + rand(-5, 5), by + 2, sk.z + rand(-5, 5), '#ef4444', 12, 12, 0.75);
    }

    sk._fxCd -= dt;
    if (sk._fxCd <= 0) {
        sk._fxCd = 0.09;
        const heights = sk.brokenApart ? [3, 6, 10] : [8, 22, 36, 48];
        heights.forEach((hy) => {
            const wy = sk.baseY + hy;
            spawnBurst(sk.x + rand(-8, 8), wy, sk.z + rand(-8, 8), '#f97316', 3, 7, 0.65);
            spawnBurst(sk.x + rand(-8, 8), wy + 0.8, sk.z + rand(-8, 8), '#ef4444', 2, 6, 0.55);
            spawnBurst(sk.x + rand(-9, 9), wy + 1.8, sk.z + rand(-9, 9), '#334155', 3, 6, 0.95);
        });
    }

    if (t >= 1) {
        sk.collapsing = false;
        sk.destroyed = true;
        sk.rebuildTimer = 0;
        sk.group.visible = false;
        if (sk.rubbleGroup) sk.rubbleGroup.visible = true;
        sfx.explosion();
        state.shake = Math.max(state.shake, 0.85);
        spawnBurst(sk.x, sk.baseY + 3.0, sk.z, '#1f2937', 24, 14, 1.1);
        spawnBurst(sk.x, sk.baseY + 2.5, sk.z, '#f97316', 16, 12, 0.8);
        showToast('🏢 Paschim Skyline Tower destroyed!', '#f97316');
    }
}

function getTrainTrackPose(theta, cx, cz, rx, rz) {
    const x = cx + Math.cos(theta) * rx;
    const z = cz + Math.sin(theta) * rz;
    const dx = -Math.sin(theta) * rx;
    const dz = Math.cos(theta) * rz;
    const y = Math.max(2.12, getWestIslandTerrainHeight(x, z));
    const yaw = Math.atan2(dx, dz);
    const tangentSpeed = Math.hypot(dx, dz) || 1;
    return { x, y, z, yaw, tangentSpeed };
}

function buildWestIslandTrain(parent) {
    const { mats } = engine;
    const cx = WEST_ISLAND_CENTER.x;
    const cz = WEST_ISLAND_CENTER.z;
    const rxIn = 102.5;
    const rzIn = 82.5;
    const rx = 107.5;
    const rz = 87.5;

    // 1. Double Railway Track (Layered gravel embankment + curbs + 3D rocks + dense sleepers + tie plates + steel rails + gantries)
    const segs = 180;
    const rc = document.createElement('canvas');
    rc.width = 128; rc.height = 128;
    const rg = rc.getContext('2d');
    rg.fillStyle = '#57534e';
    rg.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 650; i++) {
        rg.fillStyle = i % 3 === 0 ? '#78716c' : (i % 3 === 1 ? '#44403c' : '#94a3b8');
        const rxp = (i * 53 + 11) % 128;
        const ryp = (i * 97 + 23) % 128;
        rg.fillRect(rxp, ryp, 2 + (i % 3), 2 + ((i + 1) % 2));
    }
    const ballastTex = new THREE.CanvasTexture(rc);
    ballastTex.wrapS = ballastTex.wrapT = THREE.RepeatWrapping;
    ballastTex.repeat.set(2, 2);
    ballastTex.colorSpace = THREE.SRGBColorSpace;

    const ballastMat = new THREE.MeshStandardMaterial({ map: ballastTex, roughness: 0.95 });
    const shoulderMat = new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.96 });
    const trackCurbMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.8 });
    const tieMat = new THREE.MeshStandardMaterial({ color: '#5c3d24', roughness: 0.88 });
    const plateMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.4 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.88, roughness: 0.2 });
    const dum = new THREE.Object3D();

    // Two-tier sloped crushed-rock embankment + concrete border curbs spanning both tracks
    const rxMid = (rxIn + rx) * 0.5;
    const rzMid = (rzIn + rz) * 0.5;
    const midSegLen = (2 * Math.PI * ((rxMid + rzMid) * 0.5)) / segs + 0.32;
    const shoulderInst = new THREE.InstancedMesh(new THREE.BoxGeometry(9.8, 0.1, midSegLen), shoulderMat, segs);
    const bedInst = new THREE.InstancedMesh(new THREE.BoxGeometry(8.6, 0.14, midSegLen), ballastMat, segs);
    const curbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.2, midSegLen), trackCurbMat, segs * 2);
    for (let i = 0; i < segs; i++) {
        const th = (i / segs) * Math.PI * 2;
        const p = getTrainTrackPose(th, cx, cz, rxMid, rzMid);
        dum.position.set(p.x, p.y + 0.02, p.z);
        dum.rotation.set(0, p.yaw, 0);
        dum.scale.set(1, 1, 1);
        dum.updateMatrix();
        shoulderInst.setMatrixAt(i, dum.matrix);

        dum.position.set(p.x, p.y + 0.08, p.z);
        dum.updateMatrix();
        bedInst.setMatrixAt(i, dum.matrix);

        const rightX = Math.cos(p.yaw);
        const rightZ = -Math.sin(p.yaw);
        [-4.45, 4.45].forEach((off, ci) => {
            dum.position.set(p.x + rightX * off, p.y + 0.09, p.z + rightZ * off);
            dum.updateMatrix();
            curbInst.setMatrixAt(i * 2 + ci, dum.matrix);
        });
    }
    shoulderInst.instanceMatrix.needsUpdate = true;
    bedInst.instanceMatrix.needsUpdate = true;
    curbInst.instanceMatrix.needsUpdate = true;
    parent.add(shoulderInst, bedInst, curbInst);

    // 3D faceted crushed granite ballast rocks packed along center median, shoulders, and between sleepers
    const rockCount = segs * 10;
    const rockGeo = new THREE.DodecahedronGeometry(0.12, 0);
    const rockMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.88,
        metalness: 0.06,
        flatShading: true
    });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    const rockColors = [
        new THREE.Color('#64748b'),
        new THREE.Color('#78716c'),
        new THREE.Color('#57534e'),
        new THREE.Color('#94a3b8'),
        new THREE.Color('#a8a29e')
    ];
    const hash01 = (a, b) => {
        const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
        return s - Math.floor(s);
    };
    let rIdx = 0;
    for (let i = 0; i < segs; i++) {
        const thBase = (i / segs) * Math.PI * 2;
        for (let k = 0; k < 10; k++) {
            const h1 = hash01(i, k * 3 + 1);
            const h2 = hash01(i, k * 3 + 2);
            const h3 = hash01(i, k * 3 + 3);
            const th = thBase + (h1 / segs) * Math.PI * 2;
            const p = getTrainTrackPose(th, cx, cz, rxMid, rzMid);
            const rightX = Math.cos(p.yaw);
            const rightZ = -Math.sin(p.yaw);

            // Distribute across center median (-1.3..1.3), track beds (-3.3..-1.7 & 1.7..3.3), and outer shoulders
            let lat;
            if (k < 4) lat = (h2 - 0.5) * 2.5;
            else if (k < 7) lat = (k % 2 === 0 ? -1 : 1) * (3.55 + h2 * 0.75);
            else lat = (k % 2 === 0 ? -1 : 1) * (1.75 + h2 * 1.45);

            const sc = 0.65 + h3 * 0.7;
            const onSleeperZone = Math.abs(lat) > 1.4 && Math.abs(lat) < 3.6;
            const rockY = p.y + (onSleeperZone ? 0.11 : 0.145);

            dum.position.set(p.x + rightX * lat, rockY, p.z + rightZ * lat);
            dum.rotation.set(h1 * 6.28, h2 * 6.28, h3 * 6.28);
            dum.scale.set(sc * (0.9 + h1 * 0.5), sc * (0.45 + h2 * 0.3), sc * (0.85 + h3 * 0.45));
            dum.updateMatrix();
            rockInst.setMatrixAt(rIdx, dum.matrix);
            rockInst.setColorAt(rIdx, rockColors[Math.floor(h3 * rockColors.length) % rockColors.length]);
            rIdx++;
        }
    }
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    parent.add(rockInst);

    const addTrackLoop = (trkRx, trkRz) => {
        const segLen = (2 * Math.PI * ((trkRx + trkRz) * 0.5)) / segs + 0.2;
        const tieGeo = new THREE.BoxGeometry(2.65, 0.14, 0.34);
        const tieInst = new THREE.InstancedMesh(tieGeo, tieMat, segs);
        const plateGeo = new THREE.BoxGeometry(0.28, 0.05, 0.38);
        const plateInst = new THREE.InstancedMesh(plateGeo, plateMat, segs * 2);
        const railGeo = new THREE.BoxGeometry(0.14, 0.17, segLen);
        const railInst = new THREE.InstancedMesh(railGeo, railMat, segs * 2);

        for (let i = 0; i < segs; i++) {
            const th = (i / segs) * Math.PI * 2;
            const p = getTrainTrackPose(th, cx, cz, trkRx, trkRz);
            dum.position.set(p.x, p.y + 0.17, p.z);
            dum.rotation.set(0, p.yaw, 0);
            dum.scale.set(1, 1, 1);
            dum.updateMatrix();
            tieInst.setMatrixAt(i, dum.matrix);

            const rightX = Math.cos(p.yaw);
            const rightZ = -Math.sin(p.yaw);
            [-0.85, 0.85].forEach((off, ri) => {
                dum.position.set(p.x + rightX * off, p.y + 0.24, p.z + rightZ * off);
                dum.rotation.set(0, p.yaw, 0);
                dum.updateMatrix();
                plateInst.setMatrixAt(i * 2 + ri, dum.matrix);

                dum.position.set(p.x + rightX * off, p.y + 0.31, p.z + rightZ * off);
                dum.updateMatrix();
                railInst.setMatrixAt(i * 2 + ri, dum.matrix);
            });
        }
        tieInst.instanceMatrix.needsUpdate = true;
        plateInst.instanceMatrix.needsUpdate = true;
        railInst.instanceMatrix.needsUpdate = true;
        parent.add(tieInst, plateInst, railInst);
    };

    addTrackLoop(rxIn, rzIn);
    addTrackLoop(rx, rz);

    // Overhead steel portal gantries spanning across both tracks
    const gantryMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.65, roughness: 0.35 });
    for (let gi = 0; gi < 12; gi++) {
        const th = (gi / 12) * Math.PI * 2;
        const p = getTrainTrackPose(th, cx, cz, rxMid, rzMid);
        const gGrp = new THREE.Group();
        gGrp.position.set(p.x, p.y, p.z);
        gGrp.rotation.y = p.yaw;
        const postL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.2, 0.22), gantryMat);
        postL.position.set(-4.75, 2.6, 0);
        const postR = postL.clone();
        postR.position.x = 4.75;
        const beam = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.24, 0.24), gantryMat);
        beam.position.set(0, 5.15, 0);
        gGrp.add(postL, postR, beam);
        parent.add(gGrp);
    }

    // Trackside railway signal poles along the double loop
    const sigPoleMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.5, roughness: 0.5 });
    const sigGreenMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
    for (let si = 0; si < 8; si++) {
        const th = (si / 8) * Math.PI * 2 + 0.2;
        const p = getTrainTrackPose(th, cx, cz, rx + 2.6, rz + 2.6);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.6, 6), sigPoleMat);
        pole.position.set(p.x, p.y + 2.3, p.z);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), sigGreenMat);
        lamp.position.set(p.x, p.y + 4.4, p.z);
        parent.add(pole, lamp);
    }

    // 2. Paschim Rail Station Platform on North edge alongside outer track
    const stY = Math.max(2.12, getWestIslandTerrainHeight(cx, cz - rz));
    const plat = new THREE.Mesh(new THREE.BoxGeometry(24, 0.7, 5.2), mats.concrete);
    plat.position.set(cx, stY + 0.35, cz - rz - 4.4);
    plat.receiveShadow = true;
    const stRoof = new THREE.Mesh(new THREE.BoxGeometry(20, 0.25, 4.4), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.6 }));
    stRoof.position.set(cx, stY + 3.8, cz - rz - 4.4);
    parent.add(plat, stRoof);
    [-8, 0, 8].forEach((ox) => {
        const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.2, 8), mats.darkConc);
        pCol.position.set(cx + ox, stY + 2.2, cz - rz - 4.4);
        parent.add(pCol);
    });

    // 3. Train Cars: 1 Diesel Locomotive + 5 Coaches (6 cars total)
    const locoMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.38, metalness: 0.25 });
    const creamMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.45 });
    const coachMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.42, metalness: 0.2 });
    const guardCoachMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.42, metalness: 0.2 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 });
    const winMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2, metalness: 0.6 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.35 });

    const createCarBase = (len, colMat) => {
        const grp = new THREE.Group();
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, len), wheelMat);
        chassis.position.y = 0.62;
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.25, len - 0.3), colMat);
        body.position.y = 1.95;
        body.castShadow = true;
        body.receiveShadow = true;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.35, len - 0.25), creamMat);
        stripe.position.y = 1.65;
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, len - 0.5), roofMat);
        roof.position.y = 3.2;
        grp.add(chassis, body, stripe, roof);

        // Bogie wheels
        [-len * 0.34, 0, len * 0.34].forEach((wz) => {
            [-1.05, 1.05].forEach((wx) => {
                const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 10), wheelMat);
                wh.rotation.z = Math.PI / 2;
                wh.position.set(wx, 0.42, wz);
                grp.add(wh);
            });
        });
        return grp;
    };

    const loco = createCarBase(9.2, locoMat);
    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 0.15), winMat);
    cabGlass.position.set(0, 2.55, 4.48);
    const headlight = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 10), mats.headlight);
    headlight.rotation.x = Math.PI / 2;
    headlight.position.set(0, 1.9, 4.55);
    const cowcatcher = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.1, 4), wheelMat);
    cowcatcher.rotation.x = Math.PI / 2;
    cowcatcher.rotation.z = Math.PI / 4;
    cowcatcher.position.set(0, 0.65, 4.85);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.6, 8), wheelMat);
    stack.position.set(0, 3.55, 1.2);
    loco.add(cabGlass, headlight, cowcatcher, stack);
    parent.add(loco);

    const cars = [{ mesh: loco, offsetDist: 0, halfL: 4.6, halfW: 1.35, isLoco: true, x: 0, y: stY, z: 0, yaw: 0 }];
    for (let ci = 1; ci <= 5; ci++) {
        const isLast = ci === 5;
        const coach = createCarBase(8.8, isLast ? guardCoachMat : coachMat);
        [-1.3, 1.3].forEach((sx) => {
            const winBand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, 7.2), winMat);
            winBand.position.set(sx, 2.35, 0);
            coach.add(winBand);
        });
        // Gangway vestibule connector at front
        const gangway = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.1, 0.85), winMat);
        gangway.position.set(0, 1.95, 4.6);
        coach.add(gangway);
        if (isLast) {
            const tailLamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
            tailLamp.position.set(0, 1.9, -4.35);
            coach.add(tailLamp);
        }
        parent.add(coach);
        cars.push({ mesh: coach, offsetDist: ci * 9.8, halfL: 4.4, halfW: 1.35, isLoco: false, x: 0, y: stY, z: 0, yaw: 0 });
    }

    state.westTrain = {
        cx, cz, rx, rz,
        theta: 0,
        speed: 14.5,
        smokeCd: 0,
        derailed: false,
        derailTimer: 0,
        cars
    };
}

export function derailWestTrain(impX, impZ) {
    const tr = state.westTrain;
    if (!tr || tr.derailed) return;
    tr.derailed = true;
    tr.derailTimer = 22.0;

    sfx.explosion();
    sfx.crash(true);
    state.shake = Math.max(state.shake, 0.9);
    addHeat(35);
    setNews('BREAKING: Paschim Express derailed off the coastal tracks on West Island!');
    showToast('🚂💥 TRAIN DERAILED!', '#ef4444');

    const lead = tr.cars[0];
    if (lead) {
        spawnComicPopup(lead.x, lead.y + 4.2, lead.z, '🚂💥 DERAILED!', '#ef4444');
    }

    for (let i = 0; i < tr.cars.length; i++) {
        const c = tr.cars[i];
        const fwdX = Math.sin(c.yaw);
        const fwdZ = Math.cos(c.yaw);
        const awayX = c.x - (impX ?? c.x);
        const awayZ = c.z - (impZ ?? c.z);
        const awayLen = Math.hypot(awayX, awayZ) || 1;
        const sideSign = (i % 2 === 0 ? 1 : -1);

        c.vx = fwdX * (tr.speed * 0.65) + (awayX / awayLen) * rand(4, 9) + Math.cos(c.yaw) * sideSign * rand(3, 7);
        c.vz = fwdZ * (tr.speed * 0.65) + (awayZ / awayLen) * rand(4, 9) - Math.sin(c.yaw) * sideSign * rand(3, 7);
        c.vy = rand(4.8, 8.2);
        c.roll = 0;
        c.pitch = 0;
        c.rollVel = sideSign * rand(1.4, 2.6);
        c.pitchVel = rand(-1.2, 1.2);
        c.yawVel = sideSign * rand(0.8, 1.8);

        spawnBurst(c.x, c.y + 1.8, c.z, '#f97316', 12, 12, 0.65);
        spawnBurst(c.x, c.y + 1.4, c.z, '#334155', 10, 9, 0.85);
    }
}

function collideTrainCarWithWorld(c, p, allowDerail) {
    const sinY = Math.sin(c.yaw);
    const cosY = Math.cos(c.yaw);
    const pushEntityFromCar = (ent, r, isVeh) => {
        if (!ent || Math.abs((ent.y || 0) - c.y) > 3.5) return;
        const dx = ent.x - c.x;
        const dz = ent.z - c.z;
        if (dx * dx + dz * dz > (c.halfL + r + 2) ** 2) return;
        const lx = dx * cosY - dz * sinY;
        const lz = dx * sinY + dz * cosY;
        const clx = clamp(lx, -c.halfW, c.halfW);
        const clz = clamp(lz, -c.halfL, c.halfL);
        const px = lx - clx;
        const pz = lz - clz;
        const dSq = px * px + pz * pz;
        if (dSq >= r * r) return;

        if (isVeh && allowDerail) {
            const spd = Math.hypot(ent.vx || 0, ent.vz || 0);
            const canDerail = ent.kind === 'jcb' || ent.kind === 'truck';
            if (canDerail && spd >= 16) {
                derailWestTrain(ent.x, ent.z);
                return;
            }
        }

        const d = Math.sqrt(dSq) || 0.001;
        const nlx = dSq > 1e-5 ? px / d : (lx >= 0 ? 1 : -1);
        const nlz = dSq > 1e-5 ? pz / d : 0;
        const push = r - d;
        const wx = nlx * cosY + nlz * sinY;
        const wz = -nlx * sinY + nlz * cosY;
        ent.x += wx * push;
        ent.z += wz * push;

        // Moving train throws player away: fatal on foot, or ejects with HP loss when driving
        if (allowDerail && p && !p._trainHitKill && (ent === p || (isVeh && p.vehicle === ent))) {
            if (isVeh) {
                p.vehicle = null;
                ent.vx = wx * 18 + Math.sin(c.yaw) * 10;
                ent.vz = wz * 18 + Math.cos(c.yaw) * 10;
                ent.vy = Math.max(ent.vy || 0, 4.5);
                if (p.rig && p.rig.root) {
                    if (p.rig.root.parent !== engine.scene) engine.scene.add(p.rig.root);
                    p.rig.root.visible = true;
                }
            }
            p._trainHitKill = true;
            p._trainHitFatal = !isVeh;
            p._trainHitTimer = 0;
            p.parachute = false;
            if (p.parachuteMesh) p.parachuteMesh.visible = false;
            p.x = ent.x;
            p.z = ent.z;
            p.y = Math.max(p.y + 0.6, c.y + 0.8);
            p.vx = wx * 22 + Math.sin(c.yaw) * 14;
            p.vz = wz * 22 + Math.cos(c.yaw) * 14;
            p.vy = 13.5;
            if (isVeh) {
                const hpLoss = 30;
                p.hp = Math.max(1, p.hp - hpLoss);
                p.lastHurtAt = state.time || 0;
                p.invuln = 1.8;
                sfx.crash(true);
                state.shake = Math.max(state.shake, 0.8);
                spawnBurst(p.x, p.y + 0.6, p.z, '#f97316', 16, 12, 0.5);
                spawnComicPopup(p.x, p.y + 2.2, p.z, `🚂💥 THROWN OUT! -${hpLoss} HP`, '#f97316');
                showToast(`🚂💥 Vehicle hit the train! Thrown out (-${hpLoss} HP)`, '#f97316');
            } else {
                p.hp = 0;
                sfx.crash(true);
                state.shake = Math.max(state.shake, 0.9);
                spawnBurst(p.x, p.y + 0.6, p.z, '#ef4444', 18, 12, 0.5);
                spawnComicPopup(p.x, p.y + 2.2, p.z, '🚂💥 HIT BY TRAIN!', '#ef4444');
                showToast('🚂💥 Hit by the train!', '#ef4444');
            }
            return;
        }

        if (allowDerail) {
            ent.vx = (ent.vx || 0) * 0.5 + wx * (isVeh ? 10 : 8);
            ent.vz = (ent.vz || 0) * 0.5 + wz * (isVeh ? 10 : 8);
        } else {
            const dot = (ent.vx || 0) * wx + (ent.vz || 0) * wz;
            if (dot < 0) {
                ent.vx -= wx * dot * 1.15;
                ent.vz -= wz * dot * 1.15;
            }
        }
    };
    if (p && !p.vehicle && !p.aircraft) pushEntityFromCar(p, 0.65, false);
    if (state.vehicles) {
        for (let vi = 0; vi < state.vehicles.length; vi++) {
            const v = state.vehicles[vi];
            if (v && v.x < -380) pushEntityFromCar(v, (v.spec?.radius || 2.0) * 0.78, true);
        }
    }
}

export function updateWestTrain(dt) {
    const tr = state.westTrain;
    if (!tr || !tr.cars || !tr.cars.length) return;

    const p = state.player;
    const pDist = p ? dist2D(p.x, p.z, tr.cx, tr.cz) : 999;

    if (tr.derailed) {
        tr.derailTimer -= dt;
        tr.smokeCd -= dt;
        const emitSmoke = tr.smokeCd <= 0 && pDist < 220;
        if (emitSmoke) tr.smokeCd = 0.16;

        for (let i = 0; i < tr.cars.length; i++) {
            const c = tr.cars[i];
            const groundY = Math.max(RIVER_WATER_Y + 0.1, getWestIslandTerrainHeight(c.x, c.z));
            c.vy -= 22 * dt;
            c.x += c.vx * dt;
            c.z += c.vz * dt;
            c.y += c.vy * dt;

            if (c.y <= groundY + 0.12) {
                c.y = groundY + 0.12;
                if (Math.abs(c.vy) > 2.5) {
                    c.vy = -c.vy * 0.28;
                    spawnBurst(c.x, c.y + 0.5, c.z, '#94a3b8', 5, 6, 0.35);
                } else {
                    c.vy = 0;
                }
                c.vx *= Math.pow(0.08, dt);
                c.vz *= Math.pow(0.08, dt);
                c.rollVel *= Math.pow(0.15, dt);
                c.pitchVel *= Math.pow(0.15, dt);
                c.yawVel *= Math.pow(0.15, dt);
            } else {
                c.roll += c.rollVel * dt;
                c.pitch += c.pitchVel * dt;
                c.yaw += c.yawVel * dt;
            }

            c.mesh.position.set(c.x, c.y, c.z);
            c.mesh.rotation.order = 'YXZ';
            c.mesh.rotation.set(c.pitch, c.yaw, c.roll);

            if (emitSmoke) {
                spawnBurst(c.x, c.y + 1.8, c.z, i === 0 ? '#f97316' : '#475569', 2, 3.5, 0.65);
            }
            if (pDist < 220) collideTrainCarWithWorld(c, p, false);
        }

        if (tr.derailTimer <= 0) {
            tr.derailed = false;
            for (const c of tr.cars) {
                c.pitch = 0; c.roll = 0;
                c.mesh.rotation.set(0, c.yaw, 0);
            }
            if (pDist < 240) showToast('🚂 Paschim Express back on the rails!', '#38bdf8');
        }
        return;
    }

    const leadPose = getTrainTrackPose(tr.theta, tr.cx, tr.cz, tr.rx, tr.rz);
    tr.theta = (tr.theta + (tr.speed / leadPose.tangentSpeed) * dt) % (Math.PI * 2);

    for (let i = 0; i < tr.cars.length; i++) {
        const c = tr.cars[i];
        const th = tr.theta - (c.offsetDist / leadPose.tangentSpeed);
        const pose = getTrainTrackPose(th, tr.cx, tr.cz, tr.rx, tr.rz);
        c.x = pose.x;
        c.y = pose.y + 0.14;
        c.z = pose.z;
        c.yaw = pose.yaw;
        c.mesh.position.set(c.x, c.y, c.z);
        c.mesh.rotation.set(0, c.yaw, 0);

        if (c.isLoco && pDist < 190) {
            tr.smokeCd -= dt;
            if (tr.smokeCd <= 0) {
                tr.smokeCd = 0.14;
                spawnBurst(c.x + Math.sin(c.yaw) * 1.2, c.y + 3.85, c.z + Math.cos(c.yaw) * 1.2, '#cbd5e1', 2, 3.2, 0.55);
            }
        }

        if (pDist < 220) collideTrainCarWithWorld(c, p, true);
    }
}

