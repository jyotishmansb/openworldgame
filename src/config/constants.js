export const WORLD_HALF = 308; // 616 x 616 expansive metropolis!
export const WORLD_WEST = -960; // Extended West Channel + Larger Paschim Tapu Island!
export const WORLD_EAST = 920; // Extended East Riverbank + Dweep Nagar River Island!
export const ISLAND_CENTER = { x: 690, z: -20 };
export const BRIDGE_Z = -56;
export const BRIDGE_START_X = 280;
export const BRIDGE_END_X = 500;
export const BRIDGE_DECK_Y = 6.8;
export const BRIDGE_W = 13.0;
export const WEST_ISLAND_CENTER = { x: -660, z: 40 };
export const WEST_BRIDGE_Z = 56;
export const WEST_BRIDGE_START_X = -500;
export const WEST_BRIDGE_END_X = -280;
export const WEST_BRIDGE_DECK_Y = 7.4;
export const WEST_BRIDGE_W = 12.4;
export const ROADS = [-280, -224, -168, -112, -56, 0, 56, 112, 168, 224, 280]; // 10x10 city blocks
export const ROAD_HALF = 8.5; // 17-unit wide avenues
export const RIVER_WATER_Y = -0.85;
export const BUILDING_GRID_CELL = 32;

export const COSTS = { BRIBE: 500, FLARE: 500, REPAIR: 300, HOSPITAL: 400, BAIL: 500 };
export const CDS = { BRIBE: 0.75, FLARE: 11.0, ATTACK_FIST: 0.28, ATTACK_LATHI: 0.42, SHOOT: 0.18, BOMB: 0.65 };

export const VEH_SPECS = {
    suv: {
        name: 'White VIP SUV', icon: '🚙',
        maxSpeed: 33, accel: 35, rev: 14, turn: 2.55, grip: 7.5, drift: 3.0,
        radius: 2.3, halfW: 1.15, halfL: 2.42, comHeight: 0.76, durability: 1.45,
        maxHp: 130, mass: 2.4, smash: 1.5, openRider: false,
        seatY: 1.2, seatZ: 0.0, hornType: 'siren', leanMax: 0.06
    },
    bike: {
        name: 'Motorbike', icon: '🏍️',
        maxSpeed: 39, accel: 46, rev: 9, turn: 3.6, grip: 9.5, drift: 4.5,
        radius: 1.25, halfW: 0.52, halfL: 1.15, comHeight: 0.82, durability: 0.55,
        maxHp: 70, mass: 0.85, smash: 0.55, openRider: true,
        seatY: 1.15, seatZ: -0.2, hornType: 'bike', leanMax: 0.38
    },
    cycle: {
        name: 'Commuter Bicycle', icon: '🚲',
        maxSpeed: 19, accel: 25, rev: 6, turn: 4.1, grip: 11.0, drift: 6.5,
        radius: 1.05, halfW: 0.45, halfL: 0.95, comHeight: 0.85, durability: 0.35,
        maxHp: 55, mass: 0.4, smash: 0.2, openRider: true,
        seatY: 1.15, seatZ: -0.18, hornType: 'bell', leanMax: 0.28, isPedal: true
    },
    truck: {
        name: 'Indian Cargo Truck', icon: '🚛',
        maxSpeed: 24, accel: 21, rev: 10, turn: 1.75, grip: 9.0, drift: 5.5,
        radius: 3.1, halfW: 1.45, halfL: 3.45, comHeight: 0.95, durability: 2.5,
        maxHp: 240, mass: 5.2, smash: 3.2, openRider: false,
        seatY: 1.8, seatZ: 1.6, hornType: 'truck', leanMax: 0.05
    },
    auto: {
        name: 'Auto-Rickshaw', icon: '🛺',
        maxSpeed: 29, accel: 38, rev: 12, turn: 3.45, grip: 8.2, drift: 3.4,
        radius: 1.75, halfW: 0.82, halfL: 1.45, comHeight: 0.92, durability: 0.65,
        maxHp: 85, mass: 1.1, smash: 0.75, openRider: true,
        seatY: 1.02, seatZ: 0.35, hornType: 'auto', leanMax: 0.14
    },
    car: {
        name: 'City Hatchback', icon: '🚗',
        maxSpeed: 31, accel: 34, rev: 13, turn: 2.85, grip: 8.0, drift: 3.2,
        radius: 2.05, halfW: 1.02, halfL: 2.1, comHeight: 0.65, durability: 0.95,
        maxHp: 100, mass: 1.6, smash: 1.0, openRider: false,
        seatY: 1.0, seatZ: 0.0, hornType: 'car', leanMax: 0.08
    },
    jcb: {
        name: 'JCB Bulldozer', icon: '🚜',
        maxSpeed: 22, accel: 24, rev: 11, turn: 1.95, grip: 10.5, drift: 6.5,
        radius: 2.95, halfW: 1.55, halfL: 2.9, comHeight: 0.95, durability: 3.2,
        maxHp: 290, mass: 6.0, smash: 4.0, openRider: true,
        seatY: 1.95, seatZ: -0.65, hornType: 'truck', leanMax: 0.03
    },
    police: {
        name: 'Police Jeep', icon: '🚓',
        maxSpeed: 35, accel: 39, rev: 15, turn: 2.75, grip: 8.2, drift: 3.2,
        radius: 2.25, halfW: 1.12, halfL: 2.38, comHeight: 0.72, durability: 1.35,
        maxHp: 140, mass: 2.3, smash: 1.6, openRider: false,
        seatY: 1.2, seatZ: 0.0, hornType: 'police', leanMax: 0.07
    },
    tipper: {
        name: '6-Wheeler Sand Tipper', icon: '🚚',
        maxSpeed: 26, accel: 22, rev: 11, turn: 1.85, grip: 9.2, drift: 5.2,
        radius: 3.25, halfW: 1.5, halfL: 3.6, comHeight: 0.98, durability: 2.8,
        maxHp: 280, mass: 5.8, smash: 3.6, openRider: false,
        seatY: 1.85, seatZ: 1.8, hornType: 'truck', leanMax: 0.045
    },
    taxi: {
        name: 'Kaali-Peeli Taxi', icon: '🚕',
        maxSpeed: 32, accel: 35, rev: 13, turn: 2.85, grip: 8.1, drift: 3.2,
        radius: 2.08, halfW: 1.04, halfL: 2.22, comHeight: 0.65, durability: 1.0,
        maxHp: 110, mass: 1.65, smash: 1.05, openRider: false,
        seatY: 1.0, seatZ: 0.0, hornType: 'car', leanMax: 0.08
    },
    ambassador: {
        name: 'Sarkar Sedan', icon: '🚘',
        maxSpeed: 30, accel: 31, rev: 12, turn: 2.65, grip: 7.9, drift: 3.3,
        radius: 2.15, halfW: 1.06, halfL: 2.28, comHeight: 0.68, durability: 1.25,
        maxHp: 135, mass: 1.85, smash: 1.15, openRider: false,
        seatY: 1.04, seatZ: 0.0, hornType: 'car', leanMax: 0.07
    },
    sport: {
        name: 'Desi Sports Coupe', icon: '🏎️',
        maxSpeed: 42, accel: 43, rev: 16, turn: 3.1, grip: 8.8, drift: 2.7,
        radius: 2.1, halfW: 1.05, halfL: 2.25, comHeight: 0.48, durability: 0.9,
        maxHp: 105, mass: 1.5, smash: 1.1, openRider: false,
        seatY: 0.88, seatZ: -0.05, hornType: 'car', leanMax: 0.05
    },
    scooter: {
        name: 'City Scooter', icon: '🛵',
        maxSpeed: 28, accel: 36, rev: 8, turn: 3.8, grip: 9.8, drift: 4.2,
        radius: 1.15, halfW: 0.48, halfL: 1.0, comHeight: 0.78, durability: 0.45,
        maxHp: 65, mass: 0.65, smash: 0.45, openRider: true,
        seatY: 1.08, seatZ: -0.18, hornType: 'bike', leanMax: 0.34
    },
    bus: {
        name: 'Rajdhani City Bus', icon: '🚌',
        maxSpeed: 23, accel: 18, rev: 9, turn: 1.6, grip: 9.0, drift: 5.8,
        radius: 3.4, halfW: 1.45, halfL: 4.1, comHeight: 1.05, durability: 3.0,
        maxHp: 320, mass: 6.5, smash: 4.2, openRider: false,
        seatY: 1.9, seatZ: 2.5, hornType: 'truck', leanMax: 0.04
    }
};

export const AIRCRAFT_SPECS = {
    prop: { name: 'Cessna Prop Plane', icon: '✈️', maxSpeed: 58, takeoffSpeed: 18, accel: 24, turn: 1.5, radius: 3.6, isHeli: false, price: 8000 },
    jet: { name: 'Private Business Jet', icon: '🛩️', maxSpeed: 76, takeoffSpeed: 23, accel: 32, turn: 1.6, radius: 4.4, isHeli: false, price: 15000 },
    airliner: { name: 'Commercial Airliner', icon: '🛫', maxSpeed: 70, takeoffSpeed: 26, accel: 22, turn: 1.05, radius: 6.8, isHeli: false, price: 0 },
    cargo: { name: 'Cargo Transport Plane', icon: '📦', maxSpeed: 60, takeoffSpeed: 22, accel: 20, turn: 1.15, radius: 5.8, isHeli: false, price: 0 },
    heli: { name: 'Rescue Helicopter', icon: '🚁', maxSpeed: 38, takeoffSpeed: 0, accel: 28, turn: 2.2, radius: 3.4, isHeli: true, price: 12000 }
};

export const BILLBOARD_SLOGANS = [
    { top: 'VOTE FLYOVER 2045', bot: 'ALMOST STARTED!', bg: '#ff7a18', fg: '#ffffff' },
    { top: '100% POTHOLES', bot: 'FREE SUSPENSION TEST', bg: '#dc2626', fg: '#fef08a' },
    { top: 'NETAJI FOREVER', bot: 'WARD 14 KING', bg: '#16a34a', fg: '#ffffff' },
    { top: 'FREE SAMOSA WARD 4', bot: '*T&C APPLY ON POLL DAY', bg: '#ca8a04', fg: '#0f172a' },
    { top: 'METRO SOON™', bot: 'CONES SINCE 2016', bg: '#2563eb', fg: '#ffffff' },
    { top: 'TRUST THE TENDER', bot: '100% HONEST-ISH', bg: '#9333ea', fg: '#fef08a' },
    { top: 'STADIUM CRICKET 2026', bot: 'FREE PASS ON VOTE!', bg: '#059669', fg: '#ffffff' },
    { top: 'NEW VIDHAN BHAVAN', bot: 'AIR-CONDITIONED CORRIDORS', bg: '#b91c1c', fg: '#fef08a' }
];

export const IDLE_NEWS = [
    'CIVIC UPDATE: North Ring Flyover officially turns 10 — still missing its middle span!',
    'TRAFFIC ALERT: Single parked auto-rickshaw causes 3km gridlock near Central Plaza.',
    'ELECTION BUZZ: Candidates promise high-speed Wi-Fi inside every monsoon pothole.',
    'WITNESS REPORT: Man in crisp white kurta seen firing Desi Katta pistol at syndicate goons!',
    'MUNICIPAL NOTICE: Orange traffic cones officially declared the city mascot.',
    'CRICKET RIOT: Grand Stadium election match ends in pitch invasion after disputed wide ball!',
    'METRO UPDATE: Electric Metro train inaugurated for 5th time this election season!'
];

export const RANKS = [
    { min: 0, label: 'Chota Contractor' },
    { min: 25, label: 'Ward Fixer' },
    { min: 50, label: 'Syndicate Enforcer' },
    { min: 75, label: 'Chief Flyover Baron' },
    { min: 100, label: 'Supreme Contractor' }
];

export const COMBOS = {
    PUNCH_1: { name: 'Left Jab', dmg: 16, reach: 2.9, cd: 0.23, animTime: 0.42, impactAt: 0.50, lunge: 3.4, kb: 4.5, type: 'punch_light_left', shout: '💥 JAB!' },
    PUNCH_2: { name: 'Right Cross', dmg: 20, reach: 3.05, cd: 0.25, animTime: 0.46, impactAt: 0.50, lunge: 4.4, kb: 6.0, type: 'punch_light_right', shout: '💥 CROSS!' },
    PUNCH_3: { name: 'Left Hook', dmg: 26, reach: 3.2, cd: 0.27, animTime: 0.48, impactAt: 0.50, lunge: 4.8, kb: 8.5, type: 'punch_hook', shout: '🥊 HOOK!' },
    PUNCH_4: { name: 'Power Cross Finisher', dmg: 38, reach: 3.5, cd: 0.34, animTime: 0.52, impactAt: 0.50, lunge: 6.2, kb: 15.0, type: 'punch_heavy', shout: '💥 KNOCKOUT COMBO!' },

    KICK_FRONT: { name: 'Front Push Kick', dmg: 24, reach: 3.5, cd: 0.25, animTime: 0.34, impactAt: 0.36, lunge: 4.6, kb: 12.0, type: 'kick_front', shout: '🦵 FRONT KICK!' },
    KICK_HEAVY: { name: 'Dropkick Finisher', dmg: 48, reach: 4.2, cd: 0.38, animTime: 0.46, impactAt: 0.42, lunge: 7.5, kb: 22.0, type: 'kick_heavy', shout: '💥 DROPKICK FINISHER!' },

    LATHI_1: { name: 'Diagonal Slash', dmg: 32, reach: 4.3, cd: 0.22, animTime: 0.30, impactAt: 0.36, lunge: 4.6, kb: 14.0, type: 'lathi_slash_1', shout: '🏏 LATHI CRACK!' },
    LATHI_2: { name: 'Backhand Sweep', dmg: 36, reach: 4.4, cd: 0.25, animTime: 0.32, impactAt: 0.38, lunge: 4.8, kb: 16.0, type: 'lathi_slash_2', shout: '🏏 CHUKA DIYA!' },
    LATHI_3: { name: 'Overhead Smash', dmg: 52, reach: 4.6, cd: 0.34, animTime: 0.40, impactAt: 0.42, lunge: 6.0, kb: 24.0, type: 'lathi_overhead', shout: '💥 BONE CRUNCHER!' },

    COUNTER_STRIKE: { name: 'Counter Strike', dmg: 55, reach: 3.6, cd: 0.24, animTime: 0.42, impactAt: 0.48, lunge: 5.8, kb: 18.0, type: 'counter', shout: '⚡ COUNTER STRIKE!' }
};

export const HOSPITAL_POS = { x: -168, z: 168 };
export const POLICE_HQ_POS = { x: 168, z: -168 };
export const PARTY_HQ_POS = { x: 168, z: 168 };
export const BABU_OFFICE_POS = { x: -168, z: -168 };
export const DUMPYARD_POS = { x: -224, z: 112 };
export const PRINT_PRESS_POS = { x: -196, z: -28 };
export const COACHING_POS = { x: 196, z: -140 };
export const VICTORY_STAGE_POS = { x: 0, z: -224 };
export const VIDHAN_BHAVAN_POS = { x: 0, z: 224 };
export const METRO_STATION_POS = { x: -112, z: 0 };
export const CRICKET_STADIUM_POS = { x: 224, z: 0 };
export const OLD_BAZAAR_POS = { x: -56, z: -168 };
export const CONTAINER_YARD_POS = { x: -224, z: -112 };
export const LAKESIDE_GHAT_POS = { x: 112, z: -224 };
export const PETROL_PUMP_POS = { x: -112, z: 112 };
export const PETROL_PUMP2_POS = { x: 224, z: 112 };

export const NPC_CASH_DROP_CONFIG = {
    ped: { chance: 0.25, min: 60, max: 180 },
    goon: { chance: 0.45, min: 150, max: 350 },
    cop: { chance: 0.15, min: 100, max: 250 }
};

