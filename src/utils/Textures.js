import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { WORLD_HALF, ROADS, ROAD_HALF } from '../config/constants.js';
import { engine } from '../core/State.js';

export function makeGroundTexture() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 1024;
    const g = c.getContext('2d');
    g.fillStyle = '#c9bfae';
    g.fillRect(0, 0, 1024, 1024);

    const toPx = (w) => ((w + WORLD_HALF) / (WORLD_HALF * 2)) * 1024;
    const scale = 1024 / (WORLD_HALF * 2);
    const roadW = ROAD_HALF * 2 * scale;

    // Sidewalk aprons with subtle paved tile joints
    g.fillStyle = '#d8d0c1';
    for (const r of ROADS) {
        const p = toPx(r);
        g.fillRect(0, p - roadW * 0.74, 1024, roadW * 1.48);
        g.fillRect(p - roadW * 0.74, 0, roadW * 1.48, 1024);
    }
    g.strokeStyle = 'rgba(100,116,139,0.22)';
    g.lineWidth = 1;
    for (let t = 0; t < 1024; t += 16) {
        g.beginPath(); g.moveTo(t, 0); g.lineTo(t, 1024); g.moveTo(0, t); g.lineTo(1024, t); g.stroke();
    }

    // Asphalt roads with subtle aggregate grain & tar-patch repairs
    g.fillStyle = '#2d3748';
    for (const r of ROADS) {
        const p = toPx(r);
        g.fillRect(0, p - roadW / 2, 1024, roadW);
        g.fillRect(p - roadW / 2, 0, roadW, 1024);
    }
    for (let k = 0; k < 2200; k++) {
        const gx = (Math.sin(k * 12.9898) * 43758.5453 % 1 + 1) % 1 * 1024;
        const gy = (Math.sin(k * 78.233) * 24634.6345 % 1 + 1) % 1 * 1024;
        g.fillStyle = k % 3 === 0 ? 'rgba(15,23,42,0.22)' : 'rgba(203,213,225,0.08)';
        g.fillRect(gx, gy, 1.5, 1.5);
    }
    for (const r of ROADS) {
        const p = toPx(r);
        for (let a = 32; a < 1000; a += 94) {
            g.fillStyle = 'rgba(15,23,42,0.42)';
            g.fillRect(a, p - roadW * 0.25, 14, 7);
            g.fillRect(p - roadW * 0.2, a + 20, 8, 13);
            g.fillStyle = '#1e293b';
            g.beginPath(); g.arc(a + 45, p + 3, 2.2, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#0f172a';
            g.fillRect(a + 18, p - roadW / 2 + 1.5, 4, 2);
        }
    }

    // Yellow curbs
    g.strokeStyle = '#facc15';
    g.lineWidth = 2.5;
    g.setLineDash([8, 8]);
    for (const r of ROADS) {
        const p = toPx(r);
        g.beginPath();
        g.moveTo(0, p - roadW / 2 + 1.5); g.lineTo(1024, p - roadW / 2 + 1.5);
        g.moveTo(0, p + roadW / 2 - 1.5); g.lineTo(1024, p + roadW / 2 - 1.5);
        g.moveTo(p - roadW / 2 + 1.5, 0); g.lineTo(p - roadW / 2 + 1.5, 1024);
        g.moveTo(p + roadW / 2 - 1.5, 0); g.lineTo(p + roadW / 2 - 1.5, 1024);
        g.stroke();
    }

    // White center lane dashes
    g.strokeStyle = 'rgba(255,255,255,0.68)';
    g.lineWidth = 2;
    g.setLineDash([12, 12]);
    for (const r of ROADS) {
        const p = toPx(r);
        g.beginPath();
        g.moveTo(0, p); g.lineTo(1024, p);
        g.moveTo(p, 0); g.lineTo(p, 1024);
        g.stroke();
    }
    g.setLineDash([]);

    // Intersections & Zebra Crossings
    for (const rx of ROADS) {
        for (const rz of ROADS) {
            const px = toPx(rx), pz = toPx(rz);
            g.fillStyle = '#3c4a60';
            g.fillRect(px - roadW / 2, pz - roadW / 2, roadW, roadW);
            g.fillStyle = 'rgba(255,255,255,0.75)';
            for (let s = -roadW * 0.35; s <= roadW * 0.35; s += 6.2) {
                g.fillRect(px + s - 1.4, pz - roadW / 2 - 7, 2.8, 6);
                g.fillRect(px + s - 1.4, pz + roadW / 2 + 1, 2.8, 6);
                g.fillRect(px - roadW / 2 - 7, pz + s - 1.4, 6, 2.8);
                g.fillRect(px + roadW / 2 + 1, pz + s - 1.4, 6, 2.8);
            }
        }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
}

export function makeBillboardTexture(topText, botText, bg, fg) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(0, 0, 512, 24);
    g.fillRect(0, 232, 512, 24);
    g.strokeStyle = '#0f172a';
    g.lineWidth = 14;
    g.strokeRect(7, 7, 498, 242);

    g.fillStyle = '#fffbeb';
    g.beginPath(); g.arc(78, 128, 48, 0, Math.PI * 2); g.fill();
    g.lineWidth = 6; g.stroke();
    g.fillStyle = '#92400e';
    g.beginPath(); g.arc(78, 114, 17, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1e293b';
    g.beginPath(); g.arc(78, 158, 27, Math.PI, 0); g.fill();

    g.fillStyle = fg;
    g.font = '900 38px "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.fillText(topText, 316, 118);

    g.fillStyle = '#0f172a';
    g.fillRect(148, 140, 336, 46);
    g.fillStyle = '#fef08a';
    g.font = '900 25px "Segoe UI", sans-serif';
    g.fillText(botText, 316, 172);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export function flipBillboard(bb) {
    if (bb.flipped) return;
    bb.flipped = true;
    const newTex = makeBillboardTexture('VOTE THE FIXER!', '100% CORRUPT-FREE* GUARANTEE', '#16a34a', '#ffffff');
    bb.bMat.map = newTex;
    bb.bMat.needsUpdate = true;
}

export function makeTruckBackTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#eab308';
    g.fillRect(0, 0, 256, 256);

    g.fillStyle = '#dc2626';
    g.fillRect(0, 0, 256, 36);
    g.fillRect(0, 220, 256, 36);
    g.fillStyle = '#16a34a';
    g.fillRect(12, 46, 232, 164);

    g.fillStyle = '#facc15';
    g.beginPath();
    g.moveTo(128, 60); g.lineTo(170, 128); g.lineTo(128, 196); g.lineTo(86, 128);
    g.closePath(); g.fill();

    g.fillStyle = '#ffffff';
    g.font = '900 26px "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.fillText('HORN', 128, 27);
    g.fillText('PLEASE', 128, 246);

    g.fillStyle = '#dc2626';
    g.font = '900 44px "Segoe UI", sans-serif';
    g.fillText('OK', 128, 144);

    g.strokeStyle = '#0f172a';
    g.lineWidth = 8;
    g.strokeRect(4, 4, 248, 248);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

let facadeTexPool = null;
export function getBuildingFacadeTextures() {
    if (facadeTexPool) return facadeTexPool;
    const styles = [
        { base: '#d97757', accent: '#b45309', brick: true },
        { base: '#e2d5c1', accent: '#cbd5e1', brick: false },
        { base: '#f5b041', accent: '#d97706', brick: false },
        { base: '#cbd5e1', accent: '#94a3b8', brick: true }
    ];
    facadeTexPool = styles.map((st, si) => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 512;
        const g = c.getContext('2d');
        g.fillStyle = st.base;
        g.fillRect(0, 0, 256, 512);

        if (st.brick) {
            g.strokeStyle = 'rgba(0,0,0,0.12)';
            g.lineWidth = 2;
            for (let y = 0; y < 512; y += 16) {
                g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
                const off = (y / 16) % 2 === 0 ? 0 : 16;
                for (let x = off; x < 256; x += 32) {
                    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke();
                }
            }
        } else {
            for (let k = 0; k < 40; k++) {
                g.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)';
                g.fillRect((k * 47) % 230, (k * 83) % 480, 28, 18);
            }
        }

        const grad = g.createLinearGradient(0, 360, 0, 512);
        grad.addColorStop(0, 'rgba(30,27,24,0)');
        grad.addColorStop(1, 'rgba(30,27,24,0.42)');
        g.fillStyle = grad;
        g.fillRect(0, 360, 256, 152);

        g.fillStyle = '#475569';
        g.fillRect(28, 412, 200, 96);
        g.strokeStyle = '#1e293b';
        g.lineWidth = 3;
        for (let sy = 420; sy < 508; sy += 8) {
            g.beginPath(); g.moveTo(28, sy); g.lineTo(228, sy); g.stroke();
        }

        for (let wy = 44; wy < 370; wy += 76) {
            for (let wx = 32; wx < 220; wx += 74) {
                g.fillStyle = '#334155';
                g.fillRect(wx - 4, wy - 4, 48, 52);
                g.fillStyle = (wx + wy + si) % 3 === 0 ? '#fde68a' : '#1e293b';
                g.fillRect(wx, wy, 40, 44);
                g.strokeStyle = '#94a3b8';
                g.lineWidth = 2;
                g.beginPath(); g.moveTo(wx + 20, wy); g.lineTo(wx + 20, wy + 44); g.stroke();
            }
        }

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.04 });
    });
    return facadeTexPool;
}

export function makeHazardTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#dc2626';
    for (let i = -128; i < 256; i += 32) {
        g.beginPath();
        g.moveTo(i, 0); g.lineTo(i + 16, 0);
        g.lineTo(i + 144, 128); g.lineTo(i + 128, 128);
        g.closePath(); g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export function makeSignSprite(text, bg = '#16a34a', fg = '#ffffff') {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.beginPath(); g.roundRect(4, 4, 248, 56, 14); g.fill();
    g.lineWidth = 5; g.strokeStyle = '#0f172a'; g.stroke();
    g.fillStyle = fg;
    g.font = '900 24px "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.fillText(text, 128, 40);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
    sp.scale.set(5.4, 1.35, 1);
    return sp;
}

export function mountSignOnPole(parent, sp, x, y, z, groundY = 0) {
    const { mats } = engine;
    sp.position.set(x, y, z);
    const bottomY = y - (sp.scale ? sp.scale.y * 0.48 : 0.65);
    const poleH = bottomY - groundY;
    if (poleH > 0.25) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, poleH, 6), mats.pole);
        pole.position.set(x, groundY + poleH / 2, z);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.22, 8), mats.darkConc);
        base.position.set(x, groundY + 0.11, z);
        parent.add(pole, base);
    }
    parent.add(sp);
    return sp;
}

