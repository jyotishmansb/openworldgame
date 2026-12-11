import { clamp } from './utils/Math.js';
import { sfx } from './systems/Audio.js';
import { ui, webglCanvas } from './ui/DOM.js';
import { showToast, setNews } from './ui/Notifications.js';
import { initThree } from './core/Scene.js';
import {
    engine, keys, joy, camOrbit, mouseNdc, aimState,
    _cashNotePool, _particlePool, state
} from './core/State.js';
import { setTipperCrashHandler, setShopImpactHandler } from './systems/Collision.js';
import { spillSandCargo, triggerHydraulicSandDump, restartSandMission, tryStartSandMining } from './missions/SandMining.js';
import { tryOfficeBribe } from './missions/BribeOffices.js';
import { startKabzaMission, tryStartKabza, resetKabzaPlots } from './missions/KabzaMission.js';
import { startPaperLeakMission, tryStartOrDeliverPaperLeak } from './missions/PaperLeakMission.js';
import { tryEatChaiSamosa } from './world/ChaiStalls.js';
import { tryCollectHafta, loadHaftaProgress, resetHaftaProgress } from './missions/HaftaVasuli.js';
import { handleShopVehicleImpact } from './world/DestructibleShops.js';
import { createPlayerEntity } from './entities/HumanRig.js';
import { spawnVehicle, handleEnterExitVehicle } from './entities/VehicleManager.js';
import { toggleAircraftLanding } from './entities/Aircraft.js';
import { buildMetropolis } from './world/World.js';
import { spawnInitialTrafficAndCrowd } from './world/Population.js';
import { assignNextMission } from './missions/MissionManager.js';
import {
    selectWeapon, performAttack, performKickAttack,
    startReload, performGunAttack, performBombAttack
} from './player/PlayerCombat.js';
import { triggerBribe, triggerHornOrBell, tryStreetPoliceBribe } from './player/PlayerActions.js';
import { canStartMission } from './police/WantedSystem.js';
import { toggleFullMap, initMapListeners, setCustomWaypoint } from './ui/Map.js';
import { updateSimulation } from './core/GameLoop.js';

setTipperCrashHandler(spillSandCargo);
setShopImpactHandler(handleShopVehicleImpact);

export function clearEntities() {
    const { scene } = engine;
    const clearList = (arr) => { arr.forEach(e => scene.remove(e.root || e.group || e.mesh || (e.rig && e.rig.root))); arr.length = 0; };
    if (state.player) {
        if (state.player.rig.root.parent) state.player.rig.root.parent.remove(state.player.rig.root);
        state.player = null;
    }
    clearList(state.vehicles);
    clearList(state.npcs);
    clearList(state.bandhFlares);
    state.cashNotes.forEach(n => { n.mesh.visible = false; _cashNotePool.push(n.mesh); });
    state.cashNotes.length = 0;
    clearList(state.cashPickups);
    state.particles.forEach(pt => { pt.mesh.visible = false; _particlePool.push(pt.mesh); });
    state.particles.length = 0;
    clearList(state.sandHazards);
}

export function startNewCampaign() {
    const { scene } = engine;
    sfx.unlock();
    clearEntities();
    state.mode = 'PLAYING';
    state.freeRoam = false;
    state.won = false;
    state.cash = 0;
    state.influence = 0;
    state.heat = 0;
    state.stars = 0;
    state.bustedMeter = 0;
    state.bribeOfficeFees = { neta: 2000, babu: 2000 };
    if (state.destroyedShopIds) state.destroyedShopIds.clear();
    resetHaftaProgress();
    resetKabzaPlots();
    state.kabza = null;
    if (ui.kabzaHud) ui.kabzaHud.classList.remove('visible');
    if (ui.kabzaResultModal) ui.kabzaResultModal.classList.remove('visible');
    state.missionIdx = 0;
    state.mission = null;
    state.stats = {
        vehiclesStolen: 0,
        peopleBeaten: 0,
        cashCollected: 0,
        bribesPaid: 0,
        tendersFixed: 0,
        peakStars: 0,
        stuntsLanded: 0,
        timesHospitalized: 0,
        timesWasted: 0,
        timesBusted: 0
    };

    if (!scene.getObjectByName('CITY_WORLD')) {
        buildMetropolis();
    }

    const p = createPlayerEntity(0, 20);
    state.player = p;

    spawnInitialTrafficAndCrowd();

    // Spawn the White VIP SUV parked nearby while the player starts on foot
    spawnVehicle('suv', 4.5, 20, Math.PI, false, '#ffffff');
    p.vehicle = null;
    p.rig.root.visible = true;

    ui.startModal.classList.add('hidden');
    ui.helpModal.classList.add('hidden');
    ui.victoryModal.classList.add('hidden');
    ui.hud.classList.add('visible');

    showToast('🚶 Welcome to GundaRaaj – Loot City! Your White VIP SUV is parked nearby [F]!', '#facc15');
    setNews('LOOT CITY LIVE: The Fixer hits the streets on foot with a White VIP SUV on standby!');

    assignNextMission();
}

// --- Keyboard Controls ---
window.addEventListener('keydown', (e) => {
    keys[e.code] = true;

    if (e.code === 'KeyF') {
        handleEnterExitVehicle();
    } else if (e.code === 'KeyB') {
        triggerBribe();
    } else if (e.code === 'KeyE') {
        if (!e.repeat) {
            tryStreetPoliceBribe() || tryOfficeBribe() || tryStartKabza() || tryStartOrDeliverPaperLeak() || tryStartSandMining() || tryEatChaiSamosa() || tryCollectHafta();
        }
    } else if (e.code === 'KeyV') {
        if (!e.repeat) tryCollectHafta();
    } else if (e.code === 'KeyH') {
        triggerHornOrBell();
    } else if (e.code === 'KeyC') {
        state.camMode = (state.camMode + 1) % 3;
        const names = ['3D Chase Cam', 'Close Action Cam', 'High-Angle Isometric GTA Cam'];
        showToast(`📷 ${names[state.camMode]}`, '#38bdf8');
    } else if (e.code === 'Digit1') {
        selectWeapon(1);
    } else if (e.code === 'Digit2') {
        selectWeapon(2);
    } else if (e.code === 'Digit3') {
        selectWeapon(3);
    } else if (e.code === 'Digit4') {
        selectWeapon(4);
    } else if (e.code === 'KeyJ') {
        if (!e.repeat) performAttack();
    } else if (e.code === 'KeyK') {
        if (!e.repeat) performKickAttack();
    } else if (e.code === 'KeyR') {
        startReload();
    } else if (e.code === 'KeyG') {
        if (state.mode === 'PLAYING' && state.player && state.player.vehicle && state.player.vehicle.kind === 'tipper') {
            if (!e.repeat) triggerHydraulicSandDump();
        } else if (state.mode === 'PLAYING' && state.player && !state.player.vehicle && state.player.ammoBomb > 0) {
            aimState.bombAiming = true;
        }
    } else if (e.code === 'KeyQ') {
        if (state.player) {
            selectWeapon((state.player.weapon % 4) + 1);
        }
    } else if (e.code === 'KeyM') {
        if (!e.repeat) toggleFullMap();
    } else if (e.code === 'Escape') {
        if (document.pointerLockElement === webglCanvas) {
            document.exitPointerLock();
        } else if (state.mapOpen) {
            toggleFullMap(false);
        } else if (state.mode === 'PLAYING') {
            state.mode = 'PAUSED';
            ui.helpModal.classList.remove('hidden');
        } else if (state.mode === 'PAUSED') {
            state.mode = 'PLAYING';
            ui.helpModal.classList.add('hidden');
        }
    }
});

window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'KeyG' && aimState.bombAiming) {
        aimState.bombAiming = false;
        if (state.mode === 'PLAYING' && state.player && !state.player.vehicle) {
            const prevW = state.player.weapon;
            state.player.weapon = 4;
            performBombAttack();
            state.player.weapon = prevW;
            selectWeapon(prevW);
        }
    }
});

// --- GTA-Style Pointer Lock Mouse Look & Aiming ---
const _isTouchDevice = () => !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);

function updatePointerLockUI() {
    const locked = document.pointerLockElement === webglCanvas;
    const isPlaying = state.mode === 'PLAYING' && !state.mapOpen;
    const modalOpen = !!(ui.kabzaResultModal && ui.kabzaResultModal.classList.contains('visible'));
    if (locked && (!isPlaying || modalOpen) && document.exitPointerLock) {
        document.exitPointerLock();
    }
    if (ui.pointerLockHint) {
        ui.pointerLockHint.classList.toggle('visible', isPlaying && !locked && !modalOpen && !_isTouchDevice());
    }
}

document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== webglCanvas) {
        aimState.isAiming = false;
        aimState.holdingFire = false;
        camOrbit.dragging = false;
    }
    updatePointerLockUI();
});

function updateMouseNdc(e) {
    mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouseNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
}

webglCanvas.addEventListener('pointerdown', (e) => {
    updateMouseNdc(e);
    const p = state.player;
    if (state.mode !== 'PLAYING' || state.mapOpen) return;

    // Request Pointer Lock on desktop gameplay click if not yet locked
    if (e.pointerType !== 'touch' && !_isTouchDevice() && document.pointerLockElement !== webglCanvas) {
        if (webglCanvas.requestPointerLock) webglCanvas.requestPointerLock();
        return;
    }

    if (e.button === 0 && p && p.vehicle && p.vehicle.kind === 'tipper' && (p.weapon === 3 || p.weapon === 4)) {
        if (p.weapon === 3) performGunAttack();
        else performBombAttack();
        return;
    }

    if (document.pointerLockElement === webglCanvas) {
        if (e.button === 0) {
            if (p && p.weapon === 3) aimState.holdingFire = true;
            performAttack();
        } else if (e.button === 2) {
            aimState.isAiming = true;
            updatePointerLockUI();
        }
        return;
    }

    if (e.button === 0 || e.button === 1) {
        camOrbit.dragging = true;
        camOrbit.lastX = e.clientX;
        camOrbit.lastY = e.clientY;
        camOrbit.moved = 0;
    } else if (e.button === 2) {
        aimState.isAiming = true;
        updatePointerLockUI();
    }
});

window.addEventListener('pointermove', (e) => {
    if (state.player && state.player.vehicle && state.player.vehicle.kind === 'tipper') {
        updateMouseNdc(e);
    }
    if (document.pointerLockElement === webglCanvas && state.mode === 'PLAYING' && !state.mapOpen) {
        const sens = camOrbit.sensitivity || 0.0024;
        camOrbit.yaw -= (e.movementX || 0) * sens;
        camOrbit.pitch = clamp(camOrbit.pitch + (e.movementY || 0) * sens * 0.75, -0.22, 0.85);
        camOrbit.lastMouseAt = state.time || 0;
        return;
    }
    if (!camOrbit.dragging) return;
    const dx = e.clientX - camOrbit.lastX;
    const dy = e.clientY - camOrbit.lastY;
    camOrbit.lastX = e.clientX;
    camOrbit.lastY = e.clientY;
    camOrbit.moved += Math.hypot(dx, dy);
    camOrbit.yaw -= dx * 0.007;
    camOrbit.pitch = clamp(camOrbit.pitch + dy * 0.005, -0.2, 0.85);
    camOrbit.lastMouseAt = state.time || 0;
});

window.addEventListener('pointerup', (e) => {
    if (e.button === 0) aimState.holdingFire = false;
    if (e.button === 2) {
        aimState.isAiming = false;
        updatePointerLockUI();
    }
    aimState.holdingBomb = false;
    aimState.bombAiming = false;
    if (camOrbit.dragging) {
        if (camOrbit.moved < 6 && e.button === 0) {
            if (state.mode === 'PLAYING' && state.player) {
                performAttack();
            }
        }
        camOrbit.dragging = false;
    }
});

webglCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.shiftKey && state.player && !state.player.vehicle) {
        const dir = e.deltaY > 0 ? 1 : -1;
        const next = ((state.player.weapon - 1 + dir + 4) % 4) + 1;
        selectWeapon(next);
    } else {
        camOrbit.zoom = clamp(camOrbit.zoom + e.deltaY * 0.001, 0.55, 2.2);
    }
}, { passive: false });

webglCanvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
});

// --- UI Buttons ---
ui.playBtn.addEventListener('click', () => {
    startNewCampaign();
});

const supportDevBtn = document.getElementById('supportDevBtn');
const supportDevModal = document.getElementById('supportDevModal');
const closeSupportDevBtn = document.getElementById('closeSupportDevBtn');
const copyUpiBtn = document.getElementById('copyUpiBtn');
const upiIdText = document.getElementById('upiIdText');
const upiQrImg = document.getElementById('upiQrImg');
if (upiQrImg && upiIdText) {
    const upi = upiIdText.textContent.trim();
    if (upi) {
        const upiUri = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent('GundaRaj Dev')}&cu=INR`;
        const enc = encodeURIComponent(upiUri);
        upiQrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=210x210&data=${enc}`;
        upiQrImg.onerror = () => {
            if (!upiQrImg.dataset.fallback) {
                upiQrImg.dataset.fallback = '1';
                upiQrImg.src = `https://quickchart.io/qr?size=210&text=${enc}`;
            }
        };
    }
}
if (supportDevBtn && supportDevModal) {
    supportDevBtn.addEventListener('click', () => supportDevModal.classList.remove('hidden'));
    if (closeSupportDevBtn) {
        closeSupportDevBtn.addEventListener('click', () => supportDevModal.classList.add('hidden'));
    }
    supportDevModal.addEventListener('click', (e) => {
        if (e.target === supportDevModal) supportDevModal.classList.add('hidden');
    });
}
if (copyUpiBtn && upiIdText) {
    copyUpiBtn.addEventListener('click', () => {
        const upi = upiIdText.textContent.trim();
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(upi).catch(() => {});
        }
        copyUpiBtn.textContent = '✓ Copied';
        setTimeout(() => { copyUpiBtn.textContent = 'Copy'; }, 1500);
    });
}

ui.resumeBtn.addEventListener('click', () => {
    if (state.mode === 'PAUSED') state.mode = 'PLAYING';
    ui.helpModal.classList.add('hidden');
});

ui.restartFromPauseBtn.addEventListener('click', () => {
    startNewCampaign();
});

ui.freeRoamBtn.addEventListener('click', () => {
    state.mode = 'PLAYING';
    state.freeRoam = true;
    ui.victoryModal.classList.add('hidden');
    showToast('🌟 Free Roam Mode unlocked! Enjoy the chaos!', '#4ade80');
});

ui.newCampaignBtn.addEventListener('click', () => {
    startNewCampaign();
});

if (ui.camBtn) {
    ui.camBtn.addEventListener('click', () => {
        state.camMode = (state.camMode + 1) % 3;
        const names = ['3D Chase Cam', 'Close Action Cam', 'High-Angle Isometric GTA Cam'];
        showToast(`📷 ${names[state.camMode]}`, '#38bdf8');
    });
}

ui.helpBtn.addEventListener('click', () => {
    if (state.mode === 'PLAYING') {
        state.mode = 'PAUSED';
        ui.helpModal.classList.remove('hidden');
    } else if (state.mode === 'PAUSED') {
        state.mode = 'PLAYING';
        ui.helpModal.classList.add('hidden');
    }
});

if (ui.muteBtn) {
    ui.muteBtn.addEventListener('click', () => {
        sfx.muted = !sfx.muted;
        ui.muteBtn.textContent = sfx.muted ? '🔇' : '🔊';
        showToast(sfx.muted ? 'Sound Muted' : 'Sound Enabled', '#cbd5e1');
    });
}

if (ui.btnEnter) {
    ui.btnEnter.addEventListener('click', () => {
        handleEnterExitVehicle();
    });
}

if (ui.btnAttack) {
    ui.btnAttack.addEventListener('click', () => {
        performAttack();
    });
}

if (ui.enterPill) {
    ui.enterPill.addEventListener('click', () => {
        handleEnterExitVehicle();
    });
}

if (ui.btnKick) {
    ui.btnKick.addEventListener('click', () => {
        performKickAttack();
    });
}

if (ui.btnWeapon) {
    ui.btnWeapon.addEventListener('click', () => {
        if (state.player && !state.player.vehicle) {
            selectWeapon((state.player.weapon % 4) + 1);
        }
    });
}

if (ui.bribeOfficePill) {
    ui.bribeOfficePill.addEventListener('click', () => {
        tryOfficeBribe();
    });
}
if (ui.policeBribePill) {
    ui.policeBribePill.addEventListener('click', () => {
        tryStreetPoliceBribe();
    });
}
if (ui.kabzaPromptPill) {
    ui.kabzaPromptPill.addEventListener('click', () => {
        tryStartKabza();
    });
}
if (ui.paperPromptPill) {
    ui.paperPromptPill.addEventListener('click', () => {
        tryStartOrDeliverPaperLeak();
    });
}
if (ui.chaiPromptPill) {
    ui.chaiPromptPill.addEventListener('click', () => {
        tryEatChaiSamosa();
    });
}
if (ui.haftaPromptPill) {
    ui.haftaPromptPill.addEventListener('click', () => {
        tryCollectHafta();
    });
}
loadHaftaProgress();
if (ui.kabzaCloseBtn) {
    ui.kabzaCloseBtn.addEventListener('click', () => {
        ui.kabzaResultModal.classList.remove('visible');
    });
}
if (ui.kabzaRetryBtn) {
    ui.kabzaRetryBtn.addEventListener('click', () => {
        ui.kabzaResultModal.classList.remove('visible');
        if (state.lastFailedMission === 'PAPER_LEAK') {
            state.lastFailedMission = null;
            startPaperLeakMission();
        } else if (state.lastFailedMission === 'SAND_THEFT') {
            state.lastFailedMission = null;
            restartSandMission();
        } else if (state.lastKabzaPlot && !state.lastKabzaPlot.unlocked) {
            startKabzaMission(state.lastKabzaPlot);
        }
    });
}

if (ui.btnBribe) {
    ui.btnBribe.addEventListener('click', () => {
        triggerBribe();
    });
}

if (ui.btnHorn) {
    ui.btnHorn.addEventListener('click', () => {
        triggerHornOrBell();
    });
}

// --- Touch Virtual Joystick (Mobile Multitouch) ---
const _joyTap = { x: 0, y: 0, t: 0, moved: false };
let _mouseJoyDown = false;

function handleJoyTouch(e) {
    if (!ui.joyBase || !ui.joyKnob) return;
    const rect = ui.joyBase.getBoundingClientRect();
    if (!rect.width) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const touch = Array.from(e.touches).find(t => t.identifier === joy.id);
    if (!touch) return;
    if (Math.hypot(touch.clientX - _joyTap.x, touch.clientY - _joyTap.y) > 10) {
        _joyTap.moved = true;
    }
    const maxR = rect.width / 2;
    let dx = touch.clientX - cx;
    let dy = touch.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
    }
    ui.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joy.dx = dx / maxR;
    joy.dy = dy / maxR;
    joy.active = true;
}

function resetJoystick() {
    joy.active = false;
    joy.dx = 0;
    joy.dy = 0;
    joy.id = null;
    if (ui.joyKnob) ui.joyKnob.style.transform = 'translate(0px, 0px)';
}

if (ui.touchJoyWrap) {
    ui.touchJoyWrap.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (joy.id === null && e.changedTouches.length > 0) {
            const t = e.changedTouches[0];
            joy.id = t.identifier;
            _joyTap.x = t.clientX;
            _joyTap.y = t.clientY;
            _joyTap.t = performance.now();
            _joyTap.moved = false;
            handleJoyTouch(e);
        }
    }, { passive: false });
    window.addEventListener('touchmove', (e) => {
        if (joy.active && Array.from(e.touches).some(t => t.identifier === joy.id)) {
            e.preventDefault();
            handleJoyTouch(e);
        }
    }, { passive: false });
    const onJoyRelease = (e) => {
        if (joy.id !== null && Array.from(e.changedTouches).some(t => t.identifier === joy.id)) {
            const wasTap = !_joyTap.moved && (performance.now() - _joyTap.t) < 320;
            resetJoystick();
            if (wasTap && e.type === 'touchend') performAttack();
        }
    };
    window.addEventListener('touchend', onJoyRelease, { passive: true });
    window.addEventListener('touchcancel', onJoyRelease, { passive: true });

    // Support clicking the virtual joystick with mouse/pointer in mobile layout
    ui.touchJoyWrap.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return;
        e.stopPropagation();
        _mouseJoyDown = true;
        _joyTap.x = e.clientX;
        _joyTap.y = e.clientY;
        _joyTap.t = performance.now();
        _joyTap.moved = false;
    });
    window.addEventListener('pointermove', (e) => {
        if (!_mouseJoyDown || e.pointerType === 'touch') return;
        if (Math.hypot(e.clientX - _joyTap.x, e.clientY - _joyTap.y) > 10) _joyTap.moved = true;
    });
    window.addEventListener('pointerup', (e) => {
        if (!_mouseJoyDown || e.pointerType === 'touch') return;
        _mouseJoyDown = false;
        if (!_joyTap.moved && (performance.now() - _joyTap.t) < 320) performAttack();
    });
}

// --- Mobile Action Buttons (Multitouch-Safe) ---
function bindMobileHoldButton(el, onStart, onEnd) {
    if (!el) return;
    el.addEventListener('touchstart', (e) => {
        e.preventDefault();
        el.classList.add('pressed');
        onStart();
    }, { passive: false });
    const release = (e) => {
        e.preventDefault();
        el.classList.remove('pressed');
        if (onEnd) onEnd();
    };
    el.addEventListener('touchend', release, { passive: false });
    el.addEventListener('touchcancel', release, { passive: false });
}

bindMobileHoldButton(ui.mBtnJump, () => { keys['Space'] = true; }, () => { keys['Space'] = false; });
bindMobileHoldButton(ui.mBtnE, () => {
    tryStreetPoliceBribe() || tryOfficeBribe() || tryStartKabza() || tryStartOrDeliverPaperLeak() || tryStartSandMining() || tryEatChaiSamosa() || tryCollectHafta();
});
bindMobileHoldButton(ui.mBtnB, () => triggerBribe());
bindMobileHoldButton(ui.mBtnV, () => tryCollectHafta());
if (ui.mBtnE) ui.mBtnE.addEventListener('click', () => {
    tryStreetPoliceBribe() || tryOfficeBribe() || tryStartKabza() || tryStartOrDeliverPaperLeak() || tryStartSandMining() || tryEatChaiSamosa() || tryCollectHafta();
});
if (ui.mBtnB) ui.mBtnB.addEventListener('click', () => triggerBribe());
if (ui.mBtnV) ui.mBtnV.addEventListener('click', () => tryCollectHafta());

bindMobileHoldButton(ui.mBtnKick, () => performKickAttack());
bindMobileHoldButton(ui.mBtnSprint, () => { keys['ShiftLeft'] = true; }, () => { keys['ShiftLeft'] = false; });
bindMobileHoldButton(ui.mBtnEnter, () => handleEnterExitVehicle());
bindMobileHoldButton(ui.mBtnClimb, () => { keys['Space'] = true; }, () => { keys['Space'] = false; });
bindMobileHoldButton(ui.mBtnDesc, () => { keys['ShiftLeft'] = true; }, () => { keys['ShiftLeft'] = false; });
bindMobileHoldButton(ui.mBtnLand, () => toggleAircraftLanding());
if (ui.mBtnLand) ui.mBtnLand.addEventListener('click', () => toggleAircraftLanding());

// --- Window Blur Cleanup ---
window.addEventListener('blur', () => {
    aimState.holdingFire = false;
    aimState.holdingBomb = false;
    aimState.bombAiming = false;
    for (const k in keys) keys[k] = false;
    resetJoystick();
    [ui.mBtnE, ui.mBtnB, ui.mBtnV, ui.mBtnJump, ui.mBtnKick, ui.mBtnSprint, ui.mBtnEnter, ui.mBtnClimb, ui.mBtnDesc, ui.mBtnLand].forEach(b => {
        if (b) b.classList.remove('pressed');
    });
    camOrbit.dragging = false;
    if (state.player) state.player.isBlocking = false;
});

// --- Window Resize & Mobile Orientation ---
function handleViewportResize() {
    const { renderer, camera } = engine;
    if (!renderer || !camera) return;
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const isMobileTouch = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileTouch ? 1.3 : 1.25));
}
window.addEventListener('resize', handleViewportResize);
window.addEventListener('orientationchange', () => {
    handleViewportResize();
    setTimeout(handleViewportResize, 120);
});

// --- Main Animation Loop ---
let lastTime = performance.now();
function animate(currentTime) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (currentTime - lastTime) / 1000);
    lastTime = currentTime;

    if (state.mode === 'PLAYING' || state.mode === 'RECOVERING') {
        updateSimulation(dt);
        updatePointerLockUI();
    } else if (state.mode === 'START') {
        const t = currentTime * 0.00011;
        engine.camera.position.set(Math.sin(t) * 78, 28, Math.cos(t) * 78);
        engine.camera.lookAt(0, 6, 0);
    }

    engine.renderer.render(engine.scene, engine.camera);
}

// --- Engine Startup ---
initThree();
initMapListeners();
buildMetropolis();
engine.camera.position.set(0, 35, 65);
engine.camera.lookAt(0, 0, 0);
requestAnimationFrame(animate);

