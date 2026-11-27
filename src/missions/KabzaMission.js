import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { clamp, dist2D, rand } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, setNews } from '../ui/Notifications.js';
import { makeSignSprite } from '../utils/Textures.js';
import { spawnBurst } from '../systems/Pools.js';
import { buildBuildingSpatialGrid } from '../systems/Collision.js';
import { clearCustomWaypoint } from '../ui/Map.js';
import { spawnVehicle } from '../entities/VehicleManager.js';
import { spawnNpc } from '../npc/NPCManager.js';
import { engine, keys, joy, state } from '../core/State.js';

export function buildKabzaPlots(city) {
    const { mats } = engine;
    state.kabzaPlots = [];
    const plotCoords = [
        { id: 0, name: 'East Avenue Vacant Plot', x: 84, z: 28 },
        { id: 1, name: 'Midtown Corner Lot', x: 84, z: -84 },
        { id: 2, name: 'West End Open Plot', x: -84, z: 84 },
        { id: 3, name: 'Dweep Central Plot', x: 685, z: -16, y: 1.55 },
        { id: 4, name: 'Airport Road Plot', x: 712, z: -16, y: 1.55 },
        { id: 5, name: 'Paschim Harbour Plot', x: -625, z: 10, y: 2.1 }
    ];

    const dirtMat = new THREE.MeshLambertMaterial({ color: '#785a3c' });
    const brickMat = new THREE.MeshLambertMaterial({ color: '#b91c1c' });
    const wallMat = new THREE.MeshLambertMaterial({ color: '#f59e0b' });
    const roofMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });

    plotCoords.forEach((pc) => {
        const grp = new THREE.Group();
        grp.position.set(pc.x, pc.y || 0, pc.z);

        const pad = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), dirtMat);
        pad.rotation.x = -Math.PI / 2;
        pad.position.y = 0.04;
        grp.add(pad);

        [[-12.5, -12.5], [12.5, -12.5], [-12.5, 12.5], [12.5, 12.5]].forEach(([px, pz]) => {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.2, 6), mats.hazard);
            post.position.set(px, 1.1, pz);
            grp.add(post);
        });
        const tapeN = new THREE.Mesh(new THREE.BoxGeometry(25, 0.14, 0.1), mats.hazard);
        tapeN.position.set(0, 1.5, -12.5);
        const tapeS = tapeN.clone(); tapeS.position.z = 12.5;
        const tapeW = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 25), mats.hazard);
        tapeW.position.set(-12.5, 1.5, 0);
        const tapeE = tapeW.clone(); tapeE.position.x = 12.5;
        grp.add(tapeN, tapeS, tapeW, tapeE);

        const brickPile = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.1, 1.8), brickMat);
        brickPile.position.set(-8.5, 0.55, 8.2);
        const cementBags = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 1.6), mats.concrete);
        cementBags.position.set(8.2, 0.42, 8.2);
        grp.add(brickPile, cementBags);

        const ring = new THREE.Mesh(
            new THREE.RingGeometry(8.5, 10.0, 24),
            new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.12;
        grp.add(ring);

        const weedsGrp = new THREE.Group();
        for (let wi = 0; wi < 8; wi++) {
            const wMesh = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.3, 5), new THREE.MeshLambertMaterial({ color: '#657c3a' }));
            wMesh.position.set(Math.cos(wi * 0.8) * 5.2, 0.65, Math.sin(wi * 0.8) * 5.2);
            weedsGrp.add(wMesh);
        }
        grp.add(weedsGrp);

        const foundGrp = new THREE.Group();
        const slab = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.6, 9.5), mats.concrete);
        slab.position.set(0, 0.3, 0);
        foundGrp.add(slab);
        [[-5.2, -4.2], [5.2, -4.2], [-5.2, 4.2], [5.2, 4.2]].forEach(([rx, rz]) => {
            const reb = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.4, 5), mats.rebar);
            reb.position.set(rx, 1.7, rz);
            foundGrp.add(reb);
        });
        foundGrp.visible = false;
        grp.add(foundGrp);

        const wallsGrp = new THREE.Group();
        const wBack = new THREE.Mesh(new THREE.BoxGeometry(11.0, 4.2, 0.5), wallMat);
        wBack.position.set(0, 2.4, -4.2);
        const wLeft = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 8.8), wallMat);
        wLeft.position.set(-5.25, 2.4, 0);
        const wRight = wLeft.clone(); wRight.position.x = 5.25;
        const wFrontL = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.2, 0.5), wallMat);
        wFrontL.position.set(-3.6, 2.4, 4.2);
        const wFrontR = wFrontL.clone(); wFrontR.position.x = 3.6;
        wallsGrp.add(wBack, wLeft, wRight, wFrontL, wFrontR);
        wallsGrp.visible = false;
        grp.add(wallsGrp);

        const roofGrp = new THREE.Group();
        const roof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.65, 10.2), roofMat);
        roof.position.set(0, 4.8, 0);
        const banner = makeSignSprite('🏠 OWNED: NETAJI KABZA VILLA', '#16a34a', '#ffffff');
        banner.position.set(0, 6.8, 0);
        roofGrp.add(roof, banner);
        roofGrp.visible = false;
        grp.add(roofGrp);

        const sign = makeSignSprite('🏚️ VACANT PLOT (LAND KABZA)', '#ca8a04', '#0f172a');
        sign.position.set(0, 5.4, 0);
        grp.add(sign);

        city.add(grp);
        state.kabzaPlots.push({
            ...pc, r: 14.0,
            grp, ring, sign, weedsGrp, foundGrp, wallsGrp, roofGrp,
            unlocked: false
        });
    });
}

export function setKabzaPlotStageVisuals(plot, progPct) {
    if (!plot) return;
    plot.weedsGrp.visible = progPct < 25;
    if (plot.weedsGrp.visible) {
        plot.weedsGrp.scale.setScalar(Math.max(0.1, 1 - progPct / 25));
    }
    plot.foundGrp.visible = progPct >= 25;
    plot.wallsGrp.visible = progPct >= 50;
    plot.roofGrp.visible = progPct >= 95;
    if (plot.sign) plot.sign.visible = progPct < 95 && !plot.unlocked;
}

export function startKabzaMission(plot) {
    if (!plot || plot.unlocked || state.kabza) return;
    state.lastKabzaPlot = plot;
    setKabzaPlotStageVisuals(plot, 0);

    const jcb = spawnVehicle('jcb', plot.x + 11.5, plot.z + 11.5, Math.PI * 0.75, false);
    state.kabza = {
        plot,
        jcb,
        progress: 0,
        hp: 100,
        maxHp: 100,
        timer: 95.0,
        wave: 0,
        waveCd: 2.2,
        enemiesKilled: 0
    };

    sfx.tenderWin();
    showToast('🚜 LAND KABZA STARTED! Hop into the JCB [F] and excavate the plot!', '#facc15');
    setNews('BREAKING: Fixer deploys yellow JCB to illegally occupy vacant municipal plot!');
}

export function spawnKabzaEnemyWave(k) {
    k.wave++;
    const existing = state.npcs.filter(n => n.isKabzaEnemy && n.state !== 'DOWN' && n.hp > 0).length;
    const maxAllowed = 6;
    const toSpawn = Math.min(maxAllowed - existing, 2 + k.wave);
    for (let i = 0; i < toSpawn; i++) {
        const ang = rand(0, Math.PI * 2);
        const sx = k.plot.x + Math.cos(ang) * rand(17, 23);
        const sz = k.plot.z + Math.sin(ang) * rand(17, 23);
        const n = spawnNpc('goon', sx, sz);
        n.isKabzaEnemy = true;
        n.kabzaPlot = k.plot;
        n.hp = 60 + k.wave * 20;
        n.maxHp = n.hp;
        n.state = 'FIGHT';
    }
    const shouts = [
        '⚠️ WAVE ' + k.wave + ': Angry Locals & Rival Goons rushing the plot!',
        '⚠️ WAVE ' + k.wave + ': Plot Owners arrived with sticks!',
        '⚠️ WAVE ' + k.wave + ': Demolition Squad incoming — DEFEND THE HOUSE!'
    ];
    showToast(shouts[(k.wave - 1) % shouts.length], '#f87171');
}

export function finishKabzaMission(success, reason) {
    const { scene } = engine;
    const k = state.kabza;
    if (!k) return;
    state.kabza = null;
    state.paperLeak = null;
    state.mapOpen = false;
    clearCustomWaypoint();
    if (ui.fullMapOverlay) ui.fullMapOverlay.classList.remove('visible');
    if (ui.kabzaHud) ui.kabzaHud.classList.remove('visible');
    if (ui.paperHud) ui.paperHud.classList.remove('visible');
    if (ui.paperPhoneCall) ui.paperPhoneCall.classList.remove('visible');

    for (let i = state.npcs.length - 1; i >= 0; i--) {
        const n = state.npcs[i];
        if (n.isKabzaEnemy) {
            scene.remove(n.rig.root);
            state.npcs.splice(i, 1);
        }
    }

    if (success) {
        k.plot.unlocked = true;
        setKabzaPlotStageVisuals(k.plot, 100);
        state.buildings.push({ x: k.plot.x, z: k.plot.z, hw: 5.8, hd: 4.8 });
        buildBuildingSpatialGrid();

        const reward = 35000;
        state.cash += reward;
        state.stats.cashCollected += reward;
        state.influence = clamp(state.influence + 18, 0, 100);
        sfx.tenderWin();
        spawnBurst(k.plot.x, 3.0, k.plot.z, '#4ade80', 24, 12, 0.8);
        setNews('MIRACLE CONSTRUCTION: Entire 3BHK villa built in 90 seconds on disputed land!');

        if (ui.kabzaResultModal) {
            ui.kabzaResultTitle.textContent = '🏠 LAND KABZA COMPLETE!';
            ui.kabzaResultTitle.style.color = '#4ade80';
            ui.kabzaResultDesc.textContent = `Property Unlocked! +₹${reward.toLocaleString()} Cash & +18% Reputation earned!`;
            ui.kabzaRetryBtn.style.display = 'none';
            ui.kabzaResultModal.classList.add('visible');
        }
    } else {
        setKabzaPlotStageVisuals(k.plot, 0);
        sfx.wasted();
        setNews('KABZA FOILED: Angry locals chase off JCB and flatten illegal foundation!');
        if (ui.kabzaResultModal) {
            ui.kabzaResultTitle.textContent = '💥 KABZA FAILED!';
            ui.kabzaResultTitle.style.color = '#ef4444';
            ui.kabzaResultDesc.textContent = reason || 'The structure was destroyed before completion!';
            ui.kabzaRetryBtn.style.display = 'inline-block';
            ui.kabzaResultModal.classList.add('visible');
        }
    }
}

export function tryStartKabza() {
    if (state.mode !== 'PLAYING' || !state.player || state.kabza) return false;
    const p = state.player;
    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;
    for (const pl of state.kabzaPlots) {
        if (!pl.unlocked && dist2D(px, pz, pl.x, pl.z) < pl.r) {
            startKabzaMission(pl);
            return true;
        }
    }
    return false;
}

export function updateKabzaMission(dt) {
    const p = state.player;
    if (!p) return;
    const px = p.vehicle ? p.vehicle.x : p.x;
    const pz = p.vehicle ? p.vehicle.z : p.z;

    if (!state.kabza) {
        let nearPlot = null;
        for (const pl of state.kabzaPlots) {
            if (!pl.unlocked && dist2D(px, pz, pl.x, pl.z) < pl.r) {
                nearPlot = pl;
                break;
            }
        }
        if (ui.kabzaPromptPill) {
            if (nearPlot) {
                ui.kabzaPromptPill.textContent = `🏚️ ${nearPlot.name}: [E] or Tap to Start LAND KABZA!`;
                ui.kabzaPromptPill.classList.add('visible');
            } else {
                ui.kabzaPromptPill.classList.remove('visible');
            }
        }
        if (ui.kabzaHud) ui.kabzaHud.classList.remove('visible');
        return;
    }

    if (ui.kabzaPromptPill) ui.kabzaPromptPill.classList.remove('visible');
    const k = state.kabza;
    k.timer = Math.max(0, k.timer - dt);

    const v = p.vehicle;
    const inJcbOnPlot = !!(v && v.kind === 'jcb' && dist2D(v.x, v.z, k.plot.x, k.plot.z) < 16.5);
    const activelyMoving = inJcbOnPlot && (Math.hypot(v.vx, v.vz) > 1.0 || keys['KeyW'] || keys['KeyS'] || keys['KeyA'] || keys['KeyD'] || joy.active);

    if (activelyMoving) {
        k.progress = Math.min(100, k.progress + dt * 4.4);
        if (v.scoop) {
            v.scoop.rotation.x = -0.22 + Math.sin(state.time * 7.5) * 0.42;
        }
        if (Math.random() < dt * 7) {
            spawnBurst(v.x + Math.sin(v.yaw) * 2.5, 0.5, v.z + Math.cos(v.yaw) * 2.5, '#d97706', 3, 4.5, 0.4);
        }
    }

    setKabzaPlotStageVisuals(k.plot, k.progress);

    k.waveCd -= dt;
    if (k.waveCd <= 0 && k.wave < 3) {
        spawnKabzaEnemyWave(k);
        k.waveCd = 24.0;
    } else if (k.progress >= 35 && k.wave < 2) {
        spawnKabzaEnemyWave(k);
        k.waveCd = 22.0;
    } else if (k.progress >= 70 && k.wave < 3) {
        spawnKabzaEnemyWave(k);
        k.waveCd = 25.0;
    }

    const enemiesLeft = state.npcs.filter(n => n.isKabzaEnemy && n.state !== 'DOWN' && n.hp > 0).length;

    if (ui.kabzaHud) {
        ui.kabzaHud.classList.add('visible');
        const stageName = k.progress < 25 ? 'Clearing Land' : (k.progress < 50 ? 'Laying Foundation' : (k.progress < 95 ? 'Raising Walls' : 'Finishing Roof'));
        const statusIcon = activelyMoving ? '🚜' : '⏸️ PAUSED (Drive JCB!)';
        ui.kabzaStageLbl.textContent = `${statusIcon} ${stageName} (${Math.round(k.progress)}%)`;
        const mins = Math.floor(k.timer / 60);
        const secs = Math.floor(k.timer % 60);
        ui.kabzaTimerLbl.textContent = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
        ui.kabzaProgFill.style.width = `${k.progress}%`;
        ui.kabzaHpFill.style.width = `${Math.max(0, (k.hp / k.maxHp) * 100)}%`;
        ui.kabzaEnemiesLbl.textContent = `Enemies: ${enemiesLeft}`;
    }

    if (k.hp <= 0) {
        finishKabzaMission(false, 'Hostile locals demolished your unfinished structure!');
    } else if (k.timer <= 0) {
        finishKabzaMission(false, 'Time ran out before the house was completed!');
    } else if (k.progress >= 100) {
        finishKabzaMission(true);
    }
}

