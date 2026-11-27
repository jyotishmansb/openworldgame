import { clamp, lerp, rand } from '../utils/Math.js';
import { engine, camOrbit, state, _tmpV3A } from '../core/State.js';

export function updateCamera(dt, px, py, pz) {
    const { camera } = engine;
    const p = state.player;
    const sx = state.shake > 0 ? rand(-state.shake, state.shake) : 0;
    const sy = state.shake > 0 ? rand(-state.shake, state.shake) : 0;
    const z = camOrbit.zoom;

    if (state.camMode === 2) {
        const tx = px + 24 * z + sx;
        const ty = py + 44 * z + sy;
        const tz = pz + 28 * z;
        _tmpV3A.set(tx, ty, tz);
        camera.position.lerp(_tmpV3A, Math.min(1, dt * 6));
        camera.lookAt(px, py + 1.2, pz);
    } else {
        const close = state.camMode === 1;
        const activeCraft = p.aircraft || p.vehicle;
        const effYaw = activeCraft ? (activeCraft.yaw + camOrbit.yaw) : camOrbit.yaw;
        const spdExtra = p.aircraft ? (p.aircraft.speed * 0.16) : (p.vehicle ? Math.hypot(p.vehicle.vx, p.vehicle.vz) * 0.12 : 0);
        const dist = ((p.aircraft ? 23.0 : (p.vehicle ? (close ? 10.5 : 16.5) : (close ? 6.8 : 10.8))) + spdExtra) * z;
        const height = ((p.aircraft ? 8.5 : (p.vehicle ? (close ? 5.6 : 8.6) : (close ? 4.2 : 6.2))) + camOrbit.pitch * 6) * z;

        const tx = px - Math.sin(effYaw) * dist + sx;
        const ty = py + clamp(height, 3.2, 26) + sy;
        const tz = pz - Math.cos(effYaw) * dist;

        _tmpV3A.set(tx, ty, tz);
        camera.position.lerp(_tmpV3A, Math.min(1, dt * 7));
        camera.lookAt(px, py + (activeCraft ? 1.8 : 1.7), pz);

        if (activeCraft && !camOrbit.dragging) {
            camOrbit.yaw = lerp(camOrbit.yaw, 0, dt * 1.1);
        }
    }
}

