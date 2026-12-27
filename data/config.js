// Every tunable number in the game lives here.
// Items marked [default] in the brief are starting guesses and are expected to change after play-testing.
export const CONFIG = {
  version: '1.0',

  // ---- The run
  clockSeconds: 720,          // 12:00 for the whole run
  defaultDifficulty: 'medium',

  // How many steps each room's lock has (two rooms of each kind per run)
  steps: { math: 4, findit: 4, riddle: 2 },

  // ---- Penalties (seconds off the clock)
  penalties: { mathWrong: 3, hint: 10, actionHit: 5 },
  finditLockoutMs: 1000,      // a wrong find-it tap locks tapping this long

  // ---- Hero and room pacing
  heroSpeed: 55,              // scene pixels per second (a room is 160 wide)
  roomClearedMs: 1300,        // length of the "room cleared" moment (clock is stopped)
  readyMs: 1300,              // "get ready" before an action room (clock is stopped)

  // ---- The four explorers. Each perk is meant to be worth about 10 seconds a run.
  // perk is one of: mathFree, noLockout, riddleHint, actionFree
  explorers: [
    { id: 'dot',   name: 'DOT',   perk: 'mathFree',   perkText: 'First wrong sum in each number lock is free' },
    { id: 'rafi',  name: 'RAFI',  perk: 'noLockout',  perkText: 'Wrong taps never freeze an eye lock' },
    { id: 'quill', name: 'QUILL', perk: 'riddleHint', perkText: 'First riddle hint of a run is free' },
    { id: 'juno',  name: 'JUNO',  perk: 'actionFree', perkText: 'First bonk in the final dash is free' }
  ],
  perks: { shieldSeconds: 1.2 },   // how long Juno's free pass keeps her safe

  // ---- Difficulty labels shown on the pick screen
  difficulties: [
    { id: 'easy',   name: 'EASY',   note: 'Ages 6 to 8. Small sums, short words.' },
    { id: 'medium', name: 'MEDIUM', note: 'Ages 10 to 12.' },
    { id: 'hard',   name: 'HARD',   note: 'Teens and grown-ups.' }
  ],

  // ---- Find-it layouts per difficulty
  findit: {
    easy:   { cols: 5, rows: 3, clutter: 7,  targets: 2, diffRows: 2, diffs: 2, odd: 'other' },
    medium: { cols: 6, rows: 4, clutter: 13, targets: 3, diffRows: 3, diffs: 3, odd: 'flip' },
    hard:   { cols: 6, rows: 5, clutter: 22, targets: 3, diffRows: 3, diffs: 4, odd: 'flip' }
  },

  // ---- Riddles: extra letter tiles on top of the answer's letters
  riddleDecoys: { easy: 2, medium: 4, hard: 6 },

  // ---- Action rooms
  action: {
    seconds: 15,
    runner: {
      speed:  { easy: 50, medium: 62, hard: 74 },   // pixels per second
      gapMin: { easy: 8,  medium: 12, hard: 14 },
      gapMax: { easy: 13, medium: 19, hard: 24 },
      spaceMin: 52, spaceMax: 85,                    // floor between gaps
      jumpV: 120, gravity: 420
    },
    dodge: {
      interval: { easy: 1.0, medium: 0.75, hard: 0.55 },  // seconds between rocks
      fall:     { easy: 1.3, medium: 1.1,  hard: 0.9 },   // seconds a rock takes to land
      heroSpeed: 75,
      aimEvery: 3                                       // every Nth rock is aimed at the hero
    }
  },

  // ---- Pressure: how the temple falls apart as the clock runs down
  pressure: {
    shakeBelow: 60,              // seconds left when the screen shakes all the time
    tremorAt: [0.75, 0.5, 0.25], // share of the clock left when a short tremor hits
    tremorSeconds: 0.8,
    riseFrom: 0.6,               // share of the clock left when the water (or lava, vines, frost, dark) starts to creep in
    heartbeatBelow: 60,          // seconds left when the heartbeat starts
    alarmBelow: 10               // seconds left when the alarm pips start
  },

  // ---- Temple twists (which temple uses which twist is set in data/temples.json)
  twists: {
    monkey: { delaySeconds: 1.5 },                                  // how soon the monkey strikes after a step appears
    ice:    { accel: 150, friction: 200, stopZone: 10, stopSpeed: 15, dodgeAccel: 260, dodgeFriction: 220 },
    vents:  { xs: [36, 106], period: 2.0, on: 0.7, warn: 0.5, penalty: 2 },
    swim:   { speedFactor: 0.85, current: 10, bubbleBonus: 2, bubbleRise: 14 }
  },

  // ---- Daily Dash: a mini temple that is the same for everyone each day
  daily: {
    clockSeconds: 120,
    steps: { math: 3, findit: 3, riddle: 1 },
    streakNeedsWin: true        // the streak counts days in a row you ESCAPED on your first try
  }
};
