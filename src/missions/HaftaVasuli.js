import { clamp, dist2D, pick, rand } from '../utils/Math.js';
import { sfx } from '../systems/Audio.js';
import { ui } from '../ui/DOM.js';
import { showToast, setNews, spawnComicPopup } from '../ui/Notifications.js';
import { spawnBurst } from '../systems/Pools.js';
import { spawnNpc } from '../npc/NPCManager.js';
import { addHeat, canStartMission } from '../police/WantedSystem.js';
import { applyShopStageVisuals, emitShopDebris } from '../world/DestructibleShops.js';
import { state } from '../core/State.js';

const SAVE_KEY = 'dalal_raj_hafta_v1';
const WEEK_DURATION = 180; // 3 minutes per in-game week

export const HAFTA_AMOUNTS = {
    tea: 400,
    fruit: 450,
    veg: 500,
    tent: 550,
    pan: 600,
    vendor: 450,
    kiosk: 1200,
    tin: 1500,
    brick: 2500
};

const SHOP_LABELS = {
    tea: 'Chai Tapri',
    fruit: 'Fruit Cart',
    veg: 'Sabzi Stall',
    tent: 'Street Stall',
    pan: 'Paan Shop',
    vendor: 'Food Cart',
    kiosk: 'Grocery Shop',
    tin: 'Clothing Shop',
    brick: 'Restaurant / Electronics'
};

let _dialogueTimer = 0;

export function saveHaftaProgress() {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({
            week: state.hafta.week,
            paid: [...state.hafta.paidShopIds],
            closed: [...state.hafta.closedShopIds]
        }));
    } catch (e) { }
}

export function loadHaftaProgress() {
    try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        if (data && typeof data.week === 'number') {
            state.hafta.week = Math.max(1, data.week);
            state.hafta.paidShopIds = new Set(Array.isArray(data.paid) ? data.paid : []);
            state.hafta.closedShopIds = new Set(Array.isArray(data.closed) ? data.closed : []);
        }
    } catch (e) { }
}

export function resetHaftaProgress() {
    state.hafta.week = 1;
    state.hafta.weekTimer = 0;
    state.hafta.paidShopIds.clear();
    state.hafta.closedShopIds.clear();
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { }
}

function showShopDialogue(text, color = '#fef08a') {
    if (ui.haftaDialogue) {
        ui.haftaDialogue.textContent = text;
        ui.haftaDialogue.style.borderColor = color;
        ui.haftaDialogue.classList.add('visible');
        _dialogueTimer = 3.6;
    }
}

function completeHaftaPayment(shop, amount, line) {
    state.cash += amount;
    state.stats.cashCollected += amount;
    state.hafta.paidShopIds.add(shop.id);
    shop.haftaState = 'PAID';
    saveHaftaProgress();

    sfx.cash();
    spawnBurst(shop.x, 1.5, shop.z, '#4ade80', 14, 8, 0.55);
    spawnComicPopup(shop.x, 2.7, shop.z, `+ ₹${amount.toLocaleString()} HAFTA`, '#4ade80');
    showShopDialogue(line, '#4ade80');
    showToast(`💰 + ₹${amount.toLocaleString()} HAFTA collected from ${SHOP_LABELS[shop.type] || 'Shop'}!`, '#4ade80');

    if (shop.keeperRig && shop.keeperRig.armR) {
        shop.keeperRig.armR.rotation.x = -1.2;
    }
}

function triggerRandomHaftaEvent(shop) {
    const roll = Math.random();
    if (roll > 0.22) return; // Occasional (~22%)

    const evt = Math.random();
    if (evt < 0.30) {
        const cop = spawnNpc('cop', shop.x + rand(-14, 14), shop.z + rand(-14, 14));
        cop.state = 'FIGHT';
        addHeat(12);
        showToast('🕵️ Undercover cop spotted the extortion!', '#38bdf8');
        setNews('CRIME BEAT: Undercover constable witnesses roadside hafta vasuli!');
    } else if (evt < 0.58) {
        const goon = spawnNpc('goon', shop.x + rand(-10, 10), shop.z + rand(-10, 10));
        goon.state = 'FIGHT';
        spawnComicPopup(goon.x, 2.7, goon.z, '😡 YEH MERA ILAAKA HAI!', '#ef4444');
        showToast('👊 Rival gang demanding their own collection!', '#f97316');
    } else if (evt < 0.80) {
        showShopDialogue('🗣️ Nearby Shopkeepers: "Leave him alone, goonda!"', '#facc15');
        for (const n of state.npcs) {
            if (n.role === 'ped' && dist2D(shop.x, shop.z, n.x, n.z) < 22) {
                n.state = 'FLEE';
                n.fleeAngle = Math.atan2(n.x - shop.x, n.z - shop.z);
                n.rerouteTimer = 1.8;
            }
        }
    } else {
        shop.haftaState = 'CLOSED';
        state.hafta.closedShopIds.add(shop.id);
        saveHaftaProgress();
        if (shop.keeperRig && shop.keeperRig.root) shop.keeperRig.root.visible = false;
        showShopDialogue('🔒 Shopkeeper panicked & shut the shutters!', '#f87171');
    }
}

function findNearestEligibleShop(px, pz, maxDist = 4.4) {
    if (!state.destructibleShops) return null;
    let best = null, bestD = maxDist;
    for (let i = 0; i < state.destructibleShops.length; i++) {
        const sh = state.destructibleShops[i];
        if (sh.destroyed) continue;
        const d = dist2D(px, pz, sh.x, sh.z);
        if (d < bestD) { bestD = d; best = sh; }
    }
    return best;
}

export function tryCollectHafta() {
    if (state.mode !== 'PLAYING' || !state.player) return false;
    const p = state.player;
    if (p.vehicle || p.aircraft) {
        const shVeh = findNearestEligibleShop(p.vehicle ? p.vehicle.x : p.x, p.vehicle ? p.vehicle.z : p.z, 4.8);
        if (shVeh) {
            if (!canStartMission(true)) return true;
            showToast('🚶 Step out of vehicle to collect Hafta!', '#facc15');
            return true;
        }
        return false;
    }

    const shop = findNearestEligibleShop(p.x, p.z, 4.4);
    if (!shop) return false;
    if (!canStartMission(true)) return true;

    const amt = HAFTA_AMOUNTS[shop.type] || 600;
    const label = SHOP_LABELS[shop.type] || 'Shop';

    if (state.hafta.paidShopIds.has(shop.id)) {
        showShopDialogue(`✅ ${label}: "Already paid ₹${amt.toLocaleString()} for Week ${state.hafta.week}!"`, '#4ade80');
        return true;
    }
    if (state.hafta.closedShopIds.has(shop.id) || shop.haftaState === 'CLOSED') {
        showShopDialogue(`🔒 ${label} shutters are closed for this week!`, '#f87171');
        return true;
    }
    if (shop.haftaState === 'DEMANDING') return true;
    if (shop.haftaState === 'REFUSED' || shop.haftaState === 'HIDING_MONEY') {
        showShopDialogue(`😠 "I told you NO! (Kick/Hit [K/J] the shop to intimidate!)"`, '#f97316');
        return true;
    }

    // Player demands hafta first
    shop.haftaState = 'DEMANDING';
    sfx.shout();
    spawnComicPopup(p.x, 2.75, p.z, '🗣️ "Paisa nikal, hafta do!"', '#facc15');
    showShopDialogue('🗣️ You: "Paisa nikal, hafta do!"', '#facc15');

    // Roll varied shopkeeper reaction after player's demand
    setTimeout(() => {
        if (state.mode !== 'PLAYING' || shop.destroyed || shop.haftaState !== 'DEMANDING') return;
        const r = Math.random();
        if (r < 0.28) {
            completeHaftaPayment(shop, amt, `🙏 "Take ₹${amt.toLocaleString()}, bhaiya! Don't break my ${label}!"`);
        } else if (r < 0.50) {
            completeHaftaPayment(shop, amt, `😤 "Business is slow... fine, take ₹${amt.toLocaleString()}!"`);
        } else if (r < 0.72) {
            shop.haftaState = 'REFUSED';
            sfx.denied();
            spawnComicPopup(shop.x, 2.7, shop.z, '😠 NAHI DUNGA!', '#ef4444');
            showShopDialogue(`😠 "${label}: No hafta today! Beat it!" (Kick/Hit [K/J] to intimidate)`, '#ef4444');
            triggerRandomHaftaEvent(shop);
        } else if (r < 0.82) {
            shop.haftaState = 'HIDING_MONEY';
            sfx.denied();
            showShopDialogue('😰 "Cash box is empty today!" (Kick [K] to shake the money out!)', '#facc15');
        } else if (r < 0.90) {
            shop.haftaState = 'FLED';
            state.hafta.closedShopIds.add(shop.id);
            saveHaftaProgress();
            if (shop.keeperRig && shop.keeperRig.root) shop.keeperRig.root.visible = false;
            spawnComicPopup(shop.x, 2.7, shop.z, '😱 BACHAO!', '#facc15');
            showShopDialogue('😱 Shopkeeper dropped everything and ran away!', '#facc15');
        } else if (r < 0.95) {
            shop.haftaState = 'CLOSED';
            state.hafta.closedShopIds.add(shop.id);
            saveHaftaProgress();
            if (shop.keeperRig && shop.keeperRig.root) shop.keeperRig.root.visible = false;
            showShopDialogue('🔒 Shopkeeper pulled down shutters! Come back next week.', '#f87171');
        } else {
            shop.haftaState = 'REFUSED';
            addHeat(12);
            sfx.whistle();
            showShopDialogue('📱 Shopkeeper secretly tipped off the Police!', '#38bdf8');
            showToast('🚨 Shopkeeper alerted Police!', '#f87171');
        }
    }, 1800);
    return true;
}

export function hitHaftaShopAt(hitX, hitZ, reach, dmg, isHeavy, yaw) {
    if (!state.destructibleShops) return false;
    let hitAny = false;
    const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);

    for (let i = 0; i < state.destructibleShops.length; i++) {
        const shop = state.destructibleShops[i];
        if (shop.destroyed) continue;
        if (dist2D(hitX, hitZ, shop.x, shop.z) < reach + 1.55) {
            hitAny = true;
            shop.shakeTimer = 0.35;
            shop.shakeAmp = isHeavy ? 0.16 : 0.09;
            shop.hp = Math.max(0, shop.hp - dmg * 0.75);
            shop.fear = Math.min(100, (shop.fear || 0) + (isHeavy ? 52 : 30));

            emitShopDebris(shop, dirX, dirZ, isHeavy ? 5 : 3, 0.65, false);
            spawnBurst(shop.x, 1.0, shop.z, '#d6d3d1', 6, 5, 0.4);

            // Panic nearby customers/pedestrians
            for (const n of state.npcs) {
                if (n.role === 'ped' && n.state !== 'DOWN' && dist2D(shop.x, shop.z, n.x, n.z) < 16) {
                    n.state = 'FLEE';
                    n.fleeAngle = Math.atan2(n.x - shop.x, n.z - shop.z);
                    n.rerouteTimer = 1.6;
                }
            }

            if (shop.hp <= shop.maxHp * 0.55 && shop.stage < 1) {
                applyShopStageVisuals(shop, 1, false);
            }

            // Modest witness/crime heat (never instant max stars)
            addHeat(isHeavy ? 8 : 4);

            if (!state.hafta.paidShopIds.has(shop.id) && !state.hafta.closedShopIds.has(shop.id) && shop.fear >= 60) {
                const amt = HAFTA_AMOUNTS[shop.type] || 600;
                const outcome = Math.random();
                if (outcome < 0.68) {
                    completeHaftaPayment(shop, amt, `😰 "STOP! Take ₹${amt.toLocaleString()}! Please spare my shop!"`);
                } else if (outcome < 0.86) {
                    shop.haftaState = 'CLOSED';
                    state.hafta.closedShopIds.add(shop.id);
                    saveHaftaProgress();
                    if (shop.keeperRig && shop.keeperRig.root) shop.keeperRig.root.visible = false;
                    showShopDialogue('😱 Shopkeeper fled in terror & shut the shop!', '#f97316');
                } else {
                    addHeat(14);
                    sfx.whistle();
                    showShopDialogue('📱 "HELP! POLICE!" — Shopkeeper called the cops!', '#38bdf8');
                }
            } else if (shop.hp <= 0 && !shop.partialOnly) {
                applyShopStageVisuals(shop, 2, false);
                state.hafta.closedShopIds.add(shop.id);
                saveHaftaProgress();
                if (shop.keeperRig && shop.keeperRig.root) shop.keeperRig.root.visible = false;
                showShopDialogue('💥 Shop wrecked and closed!', '#ef4444');
            }
        }
    }
    return hitAny;
}

export function updateHaftaVasuli(dt) {
    if (_dialogueTimer > 0) {
        _dialogueTimer = Math.max(0, _dialogueTimer - dt);
        if (_dialogueTimer === 0 && ui.haftaDialogue) {
            ui.haftaDialogue.classList.remove('visible');
        }
    }

    if (state.mode === 'PLAYING') {
        state.hafta.weekTimer += dt;
        if (state.hafta.weekTimer >= WEEK_DURATION) {
            state.hafta.weekTimer = 0;
            state.hafta.week++;
            state.hafta.paidShopIds.clear();
            state.hafta.closedShopIds.clear();
            for (const sh of state.destructibleShops) {
                sh.haftaState = 'IDLE';
                sh.fear = 0;
                if (!sh.destroyed && sh.keeperRig && sh.keeperRig.root) {
                    sh.keeperRig.root.visible = true;
                }
            }
            saveHaftaProgress();
            showToast(`📅 Week ${state.hafta.week} Started! Fresh Hafta available at all shops!`, '#facc15');
        }
    }

    const p = state.player;
    if (!p || !ui.haftaPromptPill) return;

    const px = p.aircraft ? p.aircraft.x : (p.vehicle ? p.vehicle.x : p.x);
    const pz = p.aircraft ? p.aircraft.z : (p.vehicle ? p.vehicle.z : p.z);
    const shop = findNearestEligibleShop(px, pz, 4.4);

    if (!shop || state.mode !== 'PLAYING') {
        ui.haftaPromptPill.classList.remove('visible');
        return;
    }

    // Idle animation for nearby shopkeeper
    if (shop.keeperRig && shop.keeperRig.torso && shop.keeperRig.root.visible) {
        shop.keeperRig.torso.rotation.y = Math.sin(state.time * 2.0 + shop.x) * 0.12;
    }

    const amt = HAFTA_AMOUNTS[shop.type] || 600;
    const label = SHOP_LABELS[shop.type] || 'Shop';
    if (state.hafta.paidShopIds.has(shop.id)) {
        ui.haftaPromptPill.textContent = `✅ ${label} — PAID (Week ${state.hafta.week})`;
    } else if (state.hafta.closedShopIds.has(shop.id) || shop.haftaState === 'CLOSED') {
        ui.haftaPromptPill.textContent = `🔒 ${label} — CLOSED`;
    } else if (shop.haftaState === 'DEMANDING') {
        ui.haftaPromptPill.textContent = `⏳ ${label} — Shopkeeper thinking...`;
    } else if (shop.haftaState === 'REFUSED' || shop.haftaState === 'HIDING_MONEY') {
        ui.haftaPromptPill.textContent = `👊 [K/J] Intimidate ${label} (Fear ${Math.round(shop.fear)}%)`;
    } else {
        ui.haftaPromptPill.textContent = `💰 [V] COLLECT HAFTA — ${label} (₹${amt.toLocaleString()})`;
    }
    ui.haftaPromptPill.classList.add('visible');
}

