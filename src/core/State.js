import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';

export const keys = {};
export const joy = { active: false, dx: 0, dy: 0, id: null };
export const camOrbit = { dragging: false, moved: 0, lastX: 0, lastY: 0, yaw: 0, pitch: 0.15, zoom: 1.0, sensitivity: 0.0024, lastMouseAt: -99 };

export const aimRaycaster = new THREE.Raycaster();
export const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1);
export const aimHitVec = new THREE.Vector3();
export const mouseNdc = new THREE.Vector2(0, 0);

export const aimState = {
    hasHit: false,
    worldX: 0, worldY: 1.1, worldZ: 0,
    yaw: Math.PI,
    isAiming: false,
    holdingFire: false,
    holdingBomb: false,
    bombAiming: false,
    bombTargetX: 0, bombTargetY: 0, bombTargetZ: 0
};

export const engine = {
    renderer: null,
    scene: null,
    camera: null,
    sunLight: null,
    geos: {},
    mats: {},
    truckBackTex: null,
    aimReticleGroup: null,
    aimReticleRing: null,
    aimReticleDot: null,
    aimLaserLine: null,
    bombArcLine: null,
    bombLandingRing: null,
    muzzleFlashMesh: null,
    muzzleFlashTimer: 0
};

export const _tmpV3A = new THREE.Vector3();
export const _tmpV3B = new THREE.Vector3();
export const _tmpV3C = new THREE.Vector3();
export const _tmpMat4 = new THREE.Matrix4();
export const _tmpCol = new THREE.Color();

export const _particleMatCache = new Map();
export const _particlePool = [];
export const _bulletPool = [];
export const _cashNotePool = [];
export const shockwaves = [];

export const state = {
    mode: 'START', // START, PLAYING, PAUSED, RECOVERING, VICTORY
    camMode: 0, // 0: Chase, 1: Close Action, 2: High-Angle Isometric GTA
    freeRoam: false,
    won: false,
    time: 0,
    cash: 0,
    influence: 0,
    heat: 0,
    stars: 0,
    pendingPoliceClear: false,
    copSpawnCd: 0,
    shake: 0,
    newsTimer: 8,
    bustedMeter: 0,

    stats: {
        vehiclesStolen: 0, peopleBeaten: 0, cashCollected: 0, bribesPaid: 0,
        tendersFixed: 0, peakStars: 0, stuntsLanded: 0,
        timesHospitalized: 0, timesWasted: 0, timesBusted: 0
    },

    // Static world
    buildings: [],
    buildingGrid: new Map(),
    stadiums: [],
    flyovers: [],
    vendors: [],
    barricades: [],
    garages: [],
    billboards: [],
    landmarks: [],
    chaiStalls: [],
    destructibleShops: [],
    shopDebris: [],
    destroyedShopIds: new Set(),
    hafta: {
        week: 1,
        weekTimer: 0,
        paidShopIds: new Set(),
        closedShopIds: new Set()
    },
    explodingBarrels: [],
    sandZones: [],
    checkpoints: [],
    sandDropoffs: [],
    sandHazards: [],
    sandDumpyard: null,
    mafiaWaveCd: 4.0,
    kabzaPlots: [],
    kabza: null,
    paperSites: null,
    paperLeak: null,
    mapOpen: false,
    mapView: null,
    customWaypoint: null,
    waypointBeacon: null,
    lastKabzaPlot: null,
    bribeOffices: [],
    bribeOfficeFees: { neta: 2000, babu: 2000 },
    riverWaterMesh: null,
    riverWaterMat: null,
    westWaterMat: null,
    floatingRiverProps: [],
    swayingTrees: [],
    islandDetailGroup: null,
    westIslandDetailGroup: null,
    airportPos: null,
    atcRadar: null,
    airportMission: null,
    towerSurfaces: [],
    towerWalls: [],
    westTrain: null,
    westSkyscraper: null,
    westTower: null,

    // Dynamic entities
    player: null,
    vehicles: [],
    aircraft: [],
    nearAircraft: null,
    npcs: [],
    rallies: [],
    bandhFlares: [],
    cashNotes: [],
    cashPickups: [],
    particles: [],
    bullets: [],
    bombs: [],

    // Tender Mission
    mission: null,
    missionIdx: 0,
    beacon: null,
    nearVeh: null
};

