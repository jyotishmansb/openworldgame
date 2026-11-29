import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { engine, state } from '../core/State.js';
import { ui } from '../ui/DOM.js';

export function showToast(msg, color = '#facc15') {
    if (!ui.toastFeed) return;
    while (ui.toastFeed.children.length >= 4) {
        ui.toastFeed.firstElementChild.remove();
    }
    const el = document.createElement('div');
    el.className = 'toast';
    el.style.setProperty('--toast-accent', color);
    el.textContent = msg;
    ui.toastFeed.appendChild(el);
    setTimeout(() => el.remove(), 2200);
}

export function setNews(headline) {
    if (!ui.newsText) return;
    ui.newsText.style.opacity = '0.25';
    setTimeout(() => {
        if (ui.newsText) {
            ui.newsText.textContent = headline;
            ui.newsText.style.opacity = '1';
        }
    }, 120);
    state.newsTimer = 9.5;
}

export function spawnComicPopup(worldX, worldY, worldZ, text, color = '#facc15') {
    const v = new THREE.Vector3(worldX, worldY, worldZ);
    v.project(engine.camera);
    if (v.z > 1) return;
    const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'comic-pop';
    el.style.left = `${sx}px`;
    el.style.top = `${sy}px`;
    el.style.color = color;
    el.textContent = text;
    ui.comicLayer.appendChild(el);
    setTimeout(() => el.remove(), 960);
}

