import { clamp, lerp, rand } from '../utils/Math.js';
import { pointInBuilding, sampleFlyoverSurface } from '../systems/Collision.js';
import { engine, camOrbit, aimState, state, _tmpV3A } from '../core/State.js';

export function updateCamera(dt, px, py, pz) {
    const { camera } = engine;
    const p = state.player;
    const sx = state.shake > 0 ? rand(-state.shake, state.shake) : 0;
    const sy = state.shake > 0 ? rand(-state.shake, state.shake) : 0;
    const z = camOrbit.zoom;
    const sk = state.westSkyscraper;

    if (sk && sk.collapsing && p && p.aircraft && p.aircraft._hitSkyscraper) {
        const ang = 0.55 + sk.collapseTimer * 0.18;
        _tmpV3A.set(sk.x + Math.sin(ang) * 74 + sx, sk.baseY + 42 + sy, sk.z - Math.cos(ang) * 74);
        camera.position.lerp(_tmpV3A, Math.min(1, dt * 3.5));
        camera.lookAt(sk.x, Math.max(sk.baseY + 6, sk.group.position.y + 22), sk.z);
    } else if (p && p.aircraft && (p.aircraft.crashing || p.aircraft.dead)) {
        const a = p.aircraft;
        const ang = a.yaw + 0.65 + (a.crashTimer || 0) * 0.45;
        const minH = sampleFlyoverSurface(a.x, a.z, a.y).h + 10;
        _tmpV3A.set(a.x - Math.sin(ang) * 26 + sx, Math.max(a.y + 10, minH) + sy, a.z - Math.cos(ang) * 26);
        camera.position.lerp(_tmpV3A, Math.min(1, dt * 3.5));
        camera.lookAt(a.x, a.y + 1.5, a.z);
    } else if (state.camMode === 2) {
        const tx = px + 24 * z + sx;
        const ty = py + 44 * z + sy;
        const tz = pz + 28 * z;
        _tmpV3A.set(tx, ty, tz);
        camera.position.lerp(_tmpV3A, Math.min(1, dt * 6));
        camera.lookAt(px, py + 1.2, pz);
    } else {
        const close = state.camMode === 1;
        const activeCraft = p.aircraft || p.vehicle;
        const isAimingOnFoot = !activeCraft && (aimState.isAiming || (p.weapon === 3 && p.gunAimTimer > 0));
        const effYaw = activeCraft ? (activeCraft.yaw + camOrbit.yaw) : camOrbit.yaw;
        const spdExtra = p.aircraft ? (p.aircraft.speed * 0.16) : (p.vehicle ? Math.hypot(p.vehicle.vx, p.vehicle.vz) * 0.12 : 0);
        let dist = ((p.aircraft ? 23.0 : (p.vehicle ? (close ? 10.5 : 16.5) : (close ? 6.8 : 10.8))) + spdExtra) * z;
        if (isAimingOnFoot) dist *= 0.68;
        const height = ((p.aircraft ? 8.5 : (p.vehicle ? (close ? 5.6 : 8.6) : (isAimingOnFoot ? 3.4 : (close ? 4.2 : 6.2)))) + camOrbit.pitch * 6) * z;

        // Lightweight building collision pull-in so camera never clips inside walls
        if (!p.aircraft) {
            const steps = [0.45, 0.72, 1.0];
            for (const f of steps) {
                const cx = px - Math.sin(effYaw) * (dist * f);
                const cz = pz - Math.cos(effYaw) * (dist * f);
                if (pointInBuilding(cx, cz)) {
                    dist = Math.max(2.6, dist * Math.max(0.32, f - 0.15));
                    break;
                }
            }
        }

        const shoulderOff = isAimingOnFoot ? 0.65 : 0;
        const rightX = Math.cos(effYaw);
        const rightZ = -Math.sin(effYaw);
        const tx = px - Math.sin(effYaw) * dist + rightX * shoulderOff + sx;
        const tz = pz - Math.cos(effYaw) * dist + rightZ * shoulderOff;
        const minGroundH = sampleFlyoverSurface(tx, tz, py + 2.0).h + 1.1;
        const ty = Math.max(minGroundH, py + clamp(height, 2.2, 26)) + sy;

        _tmpV3A.set(tx, ty, tz);
        camera.position.lerp(_tmpV3A, Math.min(1, dt * (isAimingOnFoot ? 12 : 8.5)));
        camera.lookAt(
            px + rightX * (isAimingOnFoot ? 0.45 : 0),
            py + (activeCraft ? 1.8 : (isAimingOnFoot ? 1.55 : 1.7)),
            pz + rightZ * (isAimingOnFoot ? 0.45 : 0)
        );

        if (activeCraft && !camOrbit.dragging && (state.time - (camOrbit.lastMouseAt || -99)) > 1.8) {
            camOrbit.yaw = lerp(camOrbit.yaw, 0, dt * 1.1);
        }
    }
    if (engine.skyDome) engine.skyDome.position.set(camera.position.x, 0, camera.position.z);
    if (engine.outerSea) engine.outerSea.position.set(camera.position.x, -1.15, camera.position.z);
    if (engine.outerSeaMat) {
        engine.outerSeaMat.uniforms.uTime.value = state.time;
        engine.outerSeaMat.uniforms.uCamPos.value.copy(camera.position);
    }
    if (engine.isMobileTouch) {
        const targetFar = (p && p.aircraft) ? 2200 : 1400;
        if (camera.far !== targetFar) {
            camera.far = targetFar;
            camera.updateProjectionMatrix();
        }
    }
    if (engine.scene && engine.scene.fog) {
        const targetFog = (p && p.aircraft) ? 0.00078 : 0.00145;
        engine.scene.fog.density = lerp(engine.scene.fog.density, targetFog, Math.min(1, dt * 2.5));
    }
}

