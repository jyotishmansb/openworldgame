import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { clamp, dist2D, rand } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { makeBillboardTexture } from '../utils/Textures.js';
import { spawnBurst } from '../systems/Pools.js';
import { showToast, spawnComicPopup } from '../ui/Notifications.js';
import { createHumanRig } from '../entities/HumanRig.js';
import { engine, state } from '../core/State.js';

const MAX_DEBRIS = 72;
const SHOP_PROFILES = {
    tea: { maxHp: 65, resist: 0.45, colors: ['#78350f', '#cbd5e1', '#b45309', '#eab308', '#ea580c'], dust: '#d6d3d1', label: 'Chai Tapri' },
    veg: { maxHp: 55, resist: 0.35, colors: ['#a16207', '#22c55e', '#ef4444', '#f97316', '#84cc16'], dust: '#d6d3d1', label: 'Sabzi Shop' },
    fruit: { maxHp: 45, resist: 0.28, colors: ['#78350f', '#facc15', '#dc2626', '#fb923c', '#22c55e'], dust: '#e7e5e4', label: 'Fruit Cart' },
    pan: { maxHp: 60, resist: 0.42, colors: ['#dc2626', '#16a34a', '#f8fafc', '#78350f', '#facc15'], dust: '#cbd5e1', label: 'Paan Shop' },
    kiosk: { maxHp: 75, resist: 0.55, colors: ['#92400e', '#78350f', '#d97706', '#b45309'], dust: '#d6d3d1', label: 'Wooden Kiosk' },
    tin: { maxHp: 85, resist: 0.62, colors: ['#94a3b8', '#64748b', '#cbd5e1', '#78350f'], dust: '#cbd5e1', label: 'Tin-Roof Shop' },
    tent: { maxHp: 38, resist: 0.22, colors: ['#ef4444', '#f97316', '#eab308', '#94a3b8'], dust: '#e7e5e4', label: 'Roadside Tent' },
    brick: { maxHp: 220, resist: 0.92, partialOnly: true, colors: ['#9a3412', '#b91c1c', '#cbd5e1', '#78716c'], dust: '#a8a29e', label: 'Brick Stall' },
    vendor: { maxHp: 42, resist: 0.25, colors: ['#78350f', '#f97316', '#facc15', '#e2e8f0'], dust: '#e7e5e4', label: 'Food Cart' }
};

let _debrisGeos = null;
const _debrisMatCache = new Map();
const _debrisPool = [];
let _shopAssets = null;

function getDebrisGeos() {
    if (_debrisGeos) return _debrisGeos;
    _debrisGeos = {
        plank: new THREE.BoxGeometry(0.65, 0.1, 0.22),
        panel: new THREE.BoxGeometry(0.95, 0.08, 0.75),
        pole: new THREE.CylinderGeometry(0.05, 0.06, 0.9, 5),
        item: new THREE.SphereGeometry(0.14, 6, 5),
        crate: new THREE.BoxGeometry(0.38, 0.28, 0.34)
    };
    return _debrisGeos;
}

function getDebrisMat(color) {
    let m = _debrisMatCache.get(color);
    if (!m) {
        m = new THREE.MeshLambertMaterial({ color });
        _debrisMatCache.set(color, m);
    }
    return m;
}

function getShopAssets() {
    if (_shopAssets) return _shopAssets;
    _shopAssets = {
        woodDark: new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 }),
        woodLight: new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.75 }),
        tinMat: new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.55, roughness: 0.45 }),
        brickMat: new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.88 }),
        clothRed: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.85 }),
        clothBlue: new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.85 }),
        clothGreen: new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.85 }),
        clothYellow: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.85 }),
        panSign: new THREE.MeshLambertMaterial({ map: makeBillboardTexture('BANARASI PAAN', 'FRESH • ₹20', '#991b1b', '#fef08a') }),
        vegSign: new THREE.MeshLambertMaterial({ map: makeBillboardTexture('TAZA SABZI', 'FARM FRESH', '#166534', '#fef08a') }),
        fruitSign: new THREE.MeshLambertMaterial({ map: makeBillboardTexture('FRESH FRUITS', 'MANGO • APPLE', '#b45309', '#ffffff') }),
        kioskSign: new THREE.MeshLambertMaterial({ map: makeBillboardTexture('SHARMA GROCERY', 'DAILY NEEDS', '#1e40af', '#ffffff') }),
        tinSign: new THREE.MeshLambertMaterial({ map: makeBillboardTexture('BOMBAY CLOTHING', 'TAILOR & WEAR', '#7c2d12', '#fef08a') }),
        brickSign: new THREE.MeshLambertMaterial({ map: makeBillboardTexture('ROYAL RESTAURANT', 'SWEETS & CHAAT', '#991b1b', '#ffffff') }),
        elecSign: new THREE.MeshLambertMaterial({ map: makeBillboardTexture('GUPTA ELECTRONICS', 'MOBILES • TV', '#0f172a', '#38bdf8') })
    };
    return _shopAssets;
}

function spawnDebrisPiece(x, y, z, color, geoKey, vx, vy, vz, heavy = false) {
    if (state.shopDebris.length >= MAX_DEBRIS) {
        const old = state.shopDebris.shift();
        old.mesh.visible = false;
        _debrisPool.push(old.mesh);
    }
    const geos = getDebrisGeos();
    const mat = getDebrisMat(color);
    let mesh = _debrisPool.pop();
    const geo = geos[geoKey] || geos.plank;
    if (!mesh) {
        mesh = new THREE.Mesh(geo, mat);
        engine.scene.add(mesh);
    } else {
        mesh.geometry = geo;
        mesh.material = mat;
        mesh.visible = true;
    }
    mesh.position.set(x, y, z);
    mesh.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    mesh.scale.setScalar(heavy ? 1.25 : 1.0);
    state.shopDebris.push({
        mesh,
        x, y, z,
        vx, vy, vz,
        vrx: rand(-7, 7),
        vry: rand(-7, 7),
        vrz: rand(-7, 7),
        radius: heavy ? 0.65 : 0.25,
        heavy,
        life: heavy ? 9.5 : 11.5,
        maxLife: heavy ? 9.5 : 11.5
    });
}

export function emitShopDebris(shop, dirX, dirZ, count, speedScale, includeHeavy) {
    const prof = SHOP_PROFILES[shop.type] || SHOP_PROFILES.kiosk;
    const cols = prof.colors;
    for (let i = 0; i < count; i++) {
        const isHeavy = includeHeavy && i < 2;
        const geoKey = isHeavy
            ? (i === 0 ? 'panel' : 'crate')
            : (i % 3 === 0 ? 'item' : (i % 2 === 0 ? 'plank' : 'pole'));
        const col = cols[i % cols.length];
        const spd = rand(3.5, 9.5) * speedScale;
        const spreadX = dirX * spd + rand(-4.5, 4.5);
        const spreadZ = dirZ * spd + rand(-4.5, 4.5);
        spawnDebrisPiece(
            shop.x + rand(-0.9, 0.9),
            rand(0.5, 1.8),
            shop.z + rand(-0.9, 0.9),
            col,
            geoKey,
            spreadX,
            rand(2.8, 7.2) * Math.min(1.4, speedScale),
            spreadZ,
            isHeavy
        );
    }
}

export function registerDestructibleShop({
    id, type = 'kiosk', x, z, rotY = 0,
    hw = 1.2, hd = 0.8, group, parts = {}, keeperRig = null, onDestroy = null
}) {
    const prof = SHOP_PROFILES[type] || SHOP_PROFILES.kiosk;
    const collider = { x, z, hw, hd, disabled: false, shop: null };
    const shop = {
        id: id || `${type}_${Math.round(x)}_${Math.round(z)}`,
        type,
        x,
        z,
        baseX: group.position.x,
        baseZ: group.position.z,
        rotY,
        hp: prof.maxHp,
        maxHp: prof.maxHp,
        resist: prof.resist,
        partialOnly: !!prof.partialOnly,
        stage: 0,
        destroyed: false,
        shakeTimer: 0,
        shakeAmp: 0,
        hitCd: 0,
        fear: 0,
        haftaState: 'IDLE', // IDLE, REFUSED, HIDING_MONEY, FLED, CLOSED
        keeperRig,
        group,
        parts,
        collider,
        onDestroy
    };
    collider.shop = shop;
    state.buildings.push(collider);
    state.destructibleShops.push(shop);

    if (state.destroyedShopIds && state.destroyedShopIds.has(shop.id)) {
        applyShopStageVisuals(shop, 2, false);
        shop.hp = 0;
        shop.destroyed = true;
        collider.disabled = true;
        if (shop.onDestroy) shop.onDestroy(true);
    }
    return shop;
}

export function applyShopStageVisuals(shop, targetStage, withSound = true) {
    const p = shop.parts || {};
    if (targetStage >= 1 && shop.stage < 1) {
        shop.stage = 1;
        if (p.roof) {
            p.roof.position.y -= 0.48;
            p.roof.rotation.z += 0.28;
            p.roof.rotation.x += 0.18;
        }
        if (p.poles) {
            p.poles.forEach((pole, idx) => {
                if (idx % 2 === 0) {
                    pole.rotation.z = 0.45;
                    pole.position.y -= 0.25;
                }
            });
        }
        if (p.furniture) {
            p.furniture.forEach((f) => {
                f.rotation.z = Math.PI * 0.48;
                f.position.y = 0.24;
            });
        }
        if (p.sign) {
            p.sign.rotation.z = 0.32;
            p.sign.position.y -= 0.25;
        }
        if (p.items) {
            p.items.forEach((it, idx) => {
                if (idx % 2 === 0) it.visible = false;
                else {
                    it.position.y = 0.14;
                    it.rotation.z = 1.1;
                }
            });
        }
        if (withSound) sfx.hit(true);
    }

    if (targetStage >= 2 && shop.stage < 2 && !shop.partialOnly) {
        shop.stage = 2;
        shop.destroyed = true;
        shop.collider.disabled = true;
        if (state.destroyedShopIds) state.destroyedShopIds.add(shop.id);

        if (p.roof) {
            p.roof.position.y = 0.24;
            p.roof.rotation.z = 0.14;
            p.roof.rotation.x = 0.35;
        }
        if (p.poles) {
            p.poles.forEach((pole, idx) => {
                pole.rotation.z = idx % 2 === 0 ? 1.42 : -1.35;
                pole.position.y = 0.2;
            });
        }
        if (p.counter) {
            p.counter.scale.y = 0.45;
            p.counter.position.y = 0.22;
            p.counter.rotation.z = 0.16;
        }
        if (p.sign) {
            p.sign.position.y = 0.12;
            p.sign.rotation.x = -Math.PI * 0.46;
            p.sign.rotation.z = 0.3;
        }
        if (p.furniture) {
            p.furniture.forEach((f) => {
                f.rotation.z = Math.PI * 0.52;
                f.position.y = 0.2;
            });
        }
        if (p.items) {
            p.items.forEach((it) => { it.visible = false; });
        }
        if (p.ring) p.ring.visible = false;
        if (shop.onDestroy) shop.onDestroy(false);
    }
}

export function handleShopVehicleImpact(shop, ent, nx, nz, d, r, isPlayerVeh) {
    if (!shop || shop.destroyed) return false;
    if (shop.hitCd > 0) return true;
    shop.hitCd = 0.12;

    const sp = ent.spec || { mass: 1.5, smash: 1.0, radius: r };
    const speed = Math.hypot(ent.vx, ent.vz);
    const normalImpact = Math.max(0, -(ent.vx * nx + ent.vz * nz));
    const effImpact = Math.max(normalImpact, speed * 0.45);
    const smash = sp.smash || 1.0;
    const impactPower = effImpact * (0.45 + smash * 0.58);

    // Light touch at very low speed: just push out gently
    if (effImpact < 2.2) {
        ent.x += nx * (r - d);
        ent.z += nz * (r - d);
        return true;
    }

    const prof = SHOP_PROFILES[shop.type] || SHOP_PROFILES.kiosk;
    const dmgToShop = impactPower * 1.65 * (1 - prof.resist * 0.35);
    shop.hp = Math.max(0, shop.hp - dmgToShop);
    shop.shakeTimer = 0.35;
    shop.shakeAmp = clamp(impactPower * 0.012, 0.06, 0.28);

    const dirX = -nx;
    const dirZ = -nz;
    const nearPlayer = isPlayerVeh || dist2D(shop.x, shop.z, state.player.x, state.player.z) < 75;

    if (shop.hp <= 0 && !shop.partialOnly) {
        // High-speed / fatal collapse!
        applyShopStageVisuals(shop, 2, false);
        if (nearPlayer) {
            sfx.crash(smash >= 2.0);
            spawnBurst(shop.x, 1.1, shop.z, prof.dust, 14, 7.5, 0.55);
            emitShopDebris(shop, dirX, dirZ, 9, clamp(effImpact / 14, 0.7, 1.5), true);
            if (isPlayerVeh) {
                state.shake = Math.max(state.shake, clamp(0.2 + prof.resist * 0.3, 0.2, 0.55));
                spawnComicPopup(shop.x, 2.5, shop.z, 'SMASH!', '#f97316');
            }
        }
        // Vehicle plows through, slowed according to vehicle mass vs shop resistance
        const slowFactor = clamp(1 - (prof.resist * 0.52) / Math.max(0.6, smash), 0.32, 0.88);
        ent.vx *= slowFactor;
        ent.vz *= slowFactor;
        if (isPlayerVeh && effImpact > 8) {
            const vehDmg = Math.round(clamp((effImpact * prof.resist * 0.35) / Math.max(0.7, smash), 1, 14));
            if (ent.kind !== 'jcb' && ent.kind !== 'truck' && ent.kind !== 'tipper') {
                ent.hp = Math.max(10, ent.hp - vehDmg);
            }
        }
        return true;
    }

    // Partial destruction or brick impact
    if (shop.hp <= shop.maxHp * 0.58 || impactPower >= 15) {
        applyShopStageVisuals(shop, 1, nearPlayer);
        if (nearPlayer) {
            emitShopDebris(shop, dirX, dirZ, 5, 0.75, false);
            spawnBurst(shop.x, 1.0, shop.z, prof.dust, 8, 5.5, 0.45);
        }
    } else if (nearPlayer) {
        sfx.hit(false);
        emitShopDebris(shop, dirX, dirZ, 3, 0.5, false);
        spawnBurst(shop.x, 0.9, shop.z, prof.dust, 5, 4.0, 0.35);
        if (shop.parts.items) {
            const it = shop.parts.items.find(m => m.visible && m.position.y > 0.3);
            if (it) { it.position.y = 0.14; it.rotation.z = 1.2; }
        }
    }

    // Push vehicle out & recoil proportional to impact
    ent.x += nx * (r - d);
    ent.z += nz * (r - d);
    const dot = ent.vx * nx + ent.vz * nz;
    if (dot < 0) {
        const bounce = shop.partialOnly ? 1.22 : 1.12;
        ent.vx -= nx * dot * bounce;
        ent.vz -= nz * dot * bounce;
    }
    if (isPlayerVeh && effImpact > 10) {
        sfx.crash(false);
        state.shake = Math.max(state.shake, 0.28);
        if (ent.kind !== 'jcb' && ent.kind !== 'truck' && ent.kind !== 'tipper') {
            ent.hp = Math.max(10, ent.hp - Math.round(clamp(effImpact * 0.25, 2, 10)));
        }
    }
    return true;
}

export function updateDestructibleShops(dt) {
    const p = state.player;
    const px = p ? (p.aircraft ? p.aircraft.x : (p.vehicle ? p.vehicle.x : p.x)) : 0;
    const pz = p ? (p.aircraft ? p.aircraft.z : (p.vehicle ? p.vehicle.z : p.z)) : 0;
    const pv = p && p.vehicle ? p.vehicle : null;

    for (let i = 0; i < state.destructibleShops.length; i++) {
        const sh = state.destructibleShops[i];
        if (sh.hitCd > 0) sh.hitCd = Math.max(0, sh.hitCd - dt);
        if (sh.shakeTimer > 0) {
            sh.shakeTimer = Math.max(0, sh.shakeTimer - dt);
            if (sh.shakeTimer === 0) {
                sh.group.position.x = sh.baseX;
                sh.group.position.z = sh.baseZ;
                sh.group.rotation.z = 0;
            } else {
                const f = Math.sin(state.time * 55) * sh.shakeAmp * (sh.shakeTimer / 0.35);
                sh.group.position.x = sh.baseX + f;
                sh.group.position.z = sh.baseZ - f * 0.7;
                sh.group.rotation.z = f * 0.18;
            }
        }
    }

    // Update lightweight pooled debris
    for (let i = state.shopDebris.length - 1; i >= 0; i--) {
        const db = state.shopDebris[i];
        db.life -= dt;
        if (db.life <= 0 || dist2D(db.x, db.z, px, pz) > 78) {
            db.mesh.visible = false;
            _debrisPool.push(db.mesh);
            state.shopDebris.splice(i, 1);
            continue;
        }

        if (db.y > 0.14 || Math.abs(db.vy) > 0.1) {
            db.vy -= 22 * dt;
            db.x += db.vx * dt;
            db.y += db.vy * dt;
            db.z += db.vz * dt;
            db.mesh.rotation.x += db.vrx * dt;
            db.mesh.rotation.y += db.vry * dt;
            db.mesh.rotation.z += db.vrz * dt;
            if (db.y <= 0.14) {
                db.y = 0.14;
                if (Math.abs(db.vy) > 2.2) db.vy = -db.vy * 0.35;
                else db.vy = 0;
                db.vx *= 0.55;
                db.vz *= 0.55;
                db.vrx *= 0.4; db.vry *= 0.4; db.vrz *= 0.4;
            }
        } else {
            db.x += db.vx * dt;
            db.z += db.vz * dt;
            db.vx *= Math.exp(-5.5 * dt);
            db.vz *= Math.exp(-5.5 * dt);
        }

        // Player vehicle pushes debris aside; heavy debris briefly nudges speed
        if (pv) {
            const vr = pv.spec.radius;
            const dx = db.x - pv.x, dz = db.z - pv.z;
            const dSq = dx * dx + dz * dz;
            const minD = vr + db.radius;
            if (dSq < minD * minD && dSq > 0.0001) {
                const d = Math.sqrt(dSq);
                const nx = dx / d, nz = dz / d;
                const vSpd = Math.hypot(pv.vx, pv.vz);
                db.x = pv.x + nx * (minD + 0.15);
                db.z = pv.z + nz * (minD + 0.15);
                db.vx = nx * Math.max(4, vSpd * 0.85) + rand(-2, 2);
                db.vz = nz * Math.max(4, vSpd * 0.85) + rand(-2, 2);
                db.vy = rand(1.8, 4.2);
                if (db.heavy && vSpd > 5) {
                    pv.vx *= 0.93;
                    pv.vz *= 0.93;
                }
            }
        }

        db.mesh.position.set(db.x, db.y, db.z);
        if (db.life < 2.0) {
            db.mesh.scale.setScalar(clamp(db.life / 2.0, 0.05, 1.0) * (db.heavy ? 1.25 : 1.0));
        }
    }
}

export function buildRoadsideFootpathShop(parent, type, x, z, rotY = 0) {
    const { mats } = engine;
    const sa = getShopAssets();
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const parts = { poles: [], furniture: [], items: [] };
    let hw = 1.25, hd = 0.8;

    if (type === 'veg' || type === 'fruit') {
        const isFruit = type === 'fruit';
        const counter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 1.05), sa.woodDark);
        counter.position.set(0, isFruit ? 0.56 : 0.39, 0); counter.castShadow = true;
        parts.counter = counter;
        g.add(counter);

        if (isFruit) {
            // Pushcart wheels
            [-0.85, 0.85].forEach((wx) => {
                const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10), mats.tire);
                wheel.rotation.z = Math.PI / 2;
                wheel.position.set(wx, 0.24, 0);
                g.add(wheel);
            });
        }

        // Umbrella / awning poles + canopy
        [-0.95, 0.95].forEach((px) => {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 5), mats.pole);
            pole.position.set(px, 1.1, -0.35);
            parts.poles.push(pole);
            g.add(pole);
        });
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.12, 1.5), isFruit ? sa.clothYellow : sa.clothGreen);
        roof.position.set(0, 2.25, 0); roof.rotation.x = 0.14; roof.castShadow = true;
        parts.roof = roof;
        g.add(roof);

        const sign = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 0.06), isFruit ? sa.fruitSign : sa.vegSign);
        sign.position.set(0, isFruit ? 0.56 : 0.42, 0.55);
        parts.sign = sign;
        g.add(sign);

        // Crates & produce items
        const itemCols = isFruit ? ['#facc15', '#dc2626', '#fb923c'] : ['#22c55e', '#ef4444', '#f97316'];
        for (let i = 0; i < 6; i++) {
            const item = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), getDebrisMat(itemCols[i % 3]));
            item.position.set(-0.68 + (i % 3) * 0.65, isFruit ? 1.03 : 0.86, (i < 3 ? -0.18 : 0.18));
            parts.items.push(item);
            g.add(item);
        }
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.42, 0.55), sa.woodLight);
        crate.position.set(1.45, 0.21, 0.15);
        parts.furniture.push(crate);
        g.add(crate);
    } else if (type === 'pan' || type === 'kiosk' || type === 'tin') {
        const isPan = type === 'pan';
        const isTin = type === 'tin';
        const counter = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 1.2), isPan ? sa.clothRed : sa.woodDark);
        counter.position.set(0, 0.52, 0); counter.castShadow = true;
        parts.counter = counter;
        g.add(counter);

        [[-0.95, -0.5], [0.95, -0.5], [-0.95, 0.5], [0.95, 0.5]].forEach(([px, pz]) => {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.3, 5), isTin ? mats.pole : sa.woodLight);
            pole.position.set(px, 1.15, pz);
            parts.poles.push(pole);
            g.add(pole);
        });
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.14, 1.65), isTin ? sa.tinMat : (isPan ? sa.clothGreen : sa.woodLight));
        roof.position.set(0, 2.35, 0); roof.rotation.x = 0.1; roof.castShadow = true;
        parts.roof = roof;
        g.add(roof);

        const signMat = isPan ? sa.panSign : (isTin ? sa.tinSign : sa.kioskSign);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.58, 0.08), signMat);
        sign.position.set(0, 1.95, 0.65);
        parts.sign = sign;
        g.add(sign);

        for (let i = 0; i < 3; i++) {
            const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 7), getDebrisMat(['#f8fafc', '#facc15', '#ef4444'][i]));
            jar.position.set(-0.55 + i * 0.55, 1.18, 0.22);
            parts.items.push(jar);
            g.add(jar);
        }
    } else if (type === 'tent') {
        [[-1.1, -0.7], [1.1, -0.7], [-1.1, 0.7], [1.1, 0.7]].forEach(([px, pz]) => {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 5), mats.pole);
            pole.position.set(px, 1.1, pz);
            parts.poles.push(pole);
            g.add(pole);
        });
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.85, 4), sa.clothBlue);
        roof.rotation.y = Math.PI / 4;
        roof.position.set(0, 2.45, 0); roof.castShadow = true;
        parts.roof = roof;
        const table = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.75, 0.9), sa.woodLight);
        table.position.set(0, 0.38, 0);
        parts.counter = table;
        g.add(roof, table);
    } else {
        // 'brick' - sturdy small brick booth (partial damage only)
        hw = 1.35; hd = 0.9;
        const counter = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.1, 1.6), sa.brickMat);
        counter.position.set(0, 1.05, 0); counter.castShadow = true;
        parts.counter = counter;
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.2, 1.85), mats.darkConc);
        roof.position.set(0, 2.2, 0); roof.castShadow = true;
        parts.roof = roof;
        const sign = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.52, 0.08), (Math.abs(Math.round(x)) % 2 === 0) ? sa.brickSign : sa.elecSign);
        sign.position.set(0, 1.75, 0.84);
        parts.sign = sign;
        g.add(counter, roof, sign);
    }

    // Shopkeeper standing beside/behind the footpath shop
    const keeperRig = createHumanRig({
        shirt: ['#f8fafc', '#fde68a', '#bae6fd', '#fed7aa', '#bbf7d0'][state.destructibleShops.length % 5],
        pants: '#334155',
        mustache: true,
        role: 'ped',
        scale: 0.94
    });
    keeperRig.root.position.set(0.85, 0, 0.65);
    g.add(keeperRig.root);

    parent.add(g);
    registerDestructibleShop({
        id: `${type}_${Math.round(x)}_${Math.round(z)}`,
        type, x, z, rotY, hw, hd, group: g, parts, keeperRig
    });
}
