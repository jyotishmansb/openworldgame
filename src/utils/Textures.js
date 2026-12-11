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

function fitCanvasFont(g, text, startPx, minPx, maxW, weight = '900') {
    let size = startPx;
    while (size > minPx) {
        g.font = `${weight} ${size}px "Segoe UI", sans-serif`;
        if (g.measureText(text).width <= maxW) break;
        size -= 2;
    }
    return `${weight} ${size}px "Segoe UI", sans-serif`;
}

export function makeBillboardTexture(topText, botText, bg, fg) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');

    // Rich gradient background
    const grad = g.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, bg);
    grad.addColorStop(1, '#0f172a');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = grad;
    g.globalAlpha = 0.28;
    g.fillRect(0, 0, 512, 256);
    g.globalAlpha = 1;

    // Top/bottom accent bands & crisp double border
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(0, 0, 512, 20);
    g.fillRect(0, 236, 512, 20);
    g.strokeStyle = '#0f172a';
    g.lineWidth = 14;
    g.strokeRect(7, 7, 498, 242);
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 3;
    g.strokeRect(17, 17, 478, 222);

    // Emblem badge on left
    g.fillStyle = '#fffbeb';
    g.beginPath(); g.arc(76, 128, 44, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#0f172a';
    g.lineWidth = 5; g.stroke();
    g.fillStyle = '#92400e';
    g.beginPath(); g.arc(76, 114, 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1e293b';
    g.beginPath(); g.arc(76, 156, 25, Math.PI, 0); g.fill();

    // Auto-fitted top headline with shadow (never overflows right border)
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = fitCanvasFont(g, topText, 38, 20, 330);
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillText(topText, 316, 98, 330);
    g.fillStyle = fg;
    g.fillText(topText, 314, 96, 330);

    // Rounded bottom banner pill + auto-fitted subtitle
    g.fillStyle = '#0f172a';
    g.beginPath(); g.roundRect(142, 138, 344, 52, 10); g.fill();
    g.strokeStyle = 'rgba(250,204,21,0.45)';
    g.lineWidth = 2; g.stroke();
    g.fillStyle = '#fef08a';
    g.font = fitCanvasFont(g, botText, 24, 14, 318);
    g.fillText(botText, 314, 165, 318);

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
    c.width = 512; c.height = 96;
    const g = c.getContext('2d');

    g.fillStyle = bg;
    g.beginPath(); g.roundRect(6, 6, 500, 84, 18); g.fill();
    g.lineWidth = 6; g.strokeStyle = '#0f172a'; g.stroke();
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.beginPath(); g.roundRect(12, 12, 488, 72, 13); g.stroke();

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = fitCanvasFont(g, text, 34, 18, 456);
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.fillText(text, 258, 50, 456);
    g.fillStyle = fg;
    g.fillText(text, 256, 48, 456);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
    sp.scale.set(5.4, 1.05, 1);
    return sp;
}

export function makeIslandDetailTexture(repeatX = 36, repeatY = 36) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#efefef';
    g.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 65; i++) {
        g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(180,180,180,0.18)';
        const px = (i * 73) % 256;
        const py = (i * 139) % 256;
        const rx = 12 + (i % 5) * 6;
        const ry = 9 + ((i * 3) % 5) * 5;
        g.beginPath();
        g.ellipse(px, py, rx, ry, (i % 6) * 0.5, 0, Math.PI * 2);
        g.fill();
    }
    for (let i = 0; i < 750; i++) {
        g.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(110,110,110,0.16)';
        const x = (i * 59 + 13) % 256;
        const y = (i * 107 + 29) % 256;
        g.fillRect(x, y, 1 + (i % 2), 1 + ((i + 1) % 3));
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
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

