/* =========================================================
   DISPLAY & AUDIO USER PREFERENCES (SAVED IN LOCALSTORAGE)
   ========================================================= */
const SETTINGS_KEY = 'crucible_bobbin_settings_v1';
const DEFAULT_SETTINGS = {
  brightness: 85, // Comfortable default (50% - 125%)
  musicVol: 65,   // 0 - 100
  sfxVol: 75      // 0 - 100
};

let userSettings = loadUserSettings();

function loadUserSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
      return { ...DEFAULT_SETTINGS };
    }

    const readNumber = (value, fallback, min, max) => {
      const number = Number(value);
      return Number.isFinite(number)
        ? Math.max(min, Math.min(max, number))
        : fallback;
    };

    return {
      brightness: readNumber(saved.brightness, DEFAULT_SETTINGS.brightness, 50, 125),
      musicVol: readNumber(saved.musicVol, DEFAULT_SETTINGS.musicVol, 0, 100),
      sfxVol: readNumber(saved.sfxVol, DEFAULT_SETTINGS.sfxVol, 0, 100)
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveUserSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(userSettings));
  } catch {
    // The game remains playable when browser storage is disabled or full.
  }
}

/* =========================================================
   WEB AUDIO API: UPBEAT ARCADE-FORGE MUSIC & FUNNY SFX
   WITH REAL-TIME MUSIC & SFX GAIN CONTROLS
   ========================================================= */
const SoundFX = (() => {
  let ctx = null;
  let musicGain = null;
  let sfxGain = null;
  let sfxEnabled = true;
  let musicEnabled = true;
  let musicVolume = userSettings.musicVol / 100;
  let sfxVolume = userSettings.sfxVol / 100;
  let musicTimer = null;
  let stepIdx = 0;

  const BASS_SEQ = [
    130.81, 0, 130.81, 155.56,  174.61, 0, 196.00, 155.56,
    116.54, 0, 116.54, 130.81,  146.83, 0, 196.00, 174.61
  ];
  const LEAD_SEQ = [
    523.25, 622.25, 783.99, 0,   698.46, 622.25, 523.25, 392.00,
    466.16, 523.25, 622.25, 0,   587.33, 698.46, 783.99, 0
  ];
  const ARP_SEQ = [
    261.63, 311.13, 392.00, 523.25,
    349.23, 466.16, 523.25, 698.46
  ];

  function init() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
        musicGain = ctx.createGain();
        sfxGain = ctx.createGain();
        musicGain.gain.value = musicEnabled ? musicVolume : 0;
        sfxGain.gain.value = sfxEnabled ? sfxVolume : 0;
        musicGain.connect(ctx.destination);
        sfxGain.connect(ctx.destination);
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume();
    }
  }

  function updateGains() {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (musicGain) {
      musicGain.gain.setTargetAtTime(musicEnabled ? musicVolume : 0, now, 0.03);
    }
    if (sfxGain) {
      sfxGain.gain.setTargetAtTime(sfxEnabled ? sfxVolume : 0, now, 0.02);
    }
  }

  function playTone(freq, type, duration, vol = 0.12, slideTo = null, isMusic = false) {
    if (!isMusic && (!sfxEnabled || sfxVolume <= 0)) return;
    if (isMusic && (!musicEnabled || musicVolume <= 0)) return;
    init();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(isMusic ? musicGain : sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playKick() {
    if (!ctx || !musicEnabled || musicVolume <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(musicGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  function playAnvilHat(accent = false) {
    if (!ctx || !musicEnabled || musicVolume <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(accent ? 1680 : 1220, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 920 : 640, now + 0.045);
    gain.gain.setValueAtTime(accent ? 0.025 : 0.014, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.055);
    osc.connect(gain);
    gain.connect(musicGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  function startMusic() {
    if (!musicEnabled || musicTimer) return;
    init();
    if (!ctx) return;

    musicTimer = setInterval(() => {
      if (!musicEnabled || musicVolume <= 0 || !ctx || ctx.state !== 'running') return;

      if (stepIdx % 4 === 0) playKick();
      if (stepIdx % 2 === 1) playAnvilHat(stepIdx % 4 === 3);

      const bass = BASS_SEQ[stepIdx % BASS_SEQ.length];
      if (bass > 0) {
        playTone(bass, 'triangle', 0.2, 0.08, bass * 0.98, true);
      }

      const lead = LEAD_SEQ[stepIdx % LEAD_SEQ.length];
      if (lead > 0) {
        playTone(lead, 'sine', 0.21, 0.045, lead * 1.01, true);
      }

      if (stepIdx % 2 === 0) {
        const arp = ARP_SEQ[(stepIdx / 2) % ARP_SEQ.length];
        playTone(arp, 'triangle', 0.12, 0.022, null, true);
      }

      stepIdx = (stepIdx + 1) % 32;
    }, 215);
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  return {
    init,
    startMusic,
    stopMusic,
    isSfxEnabled: () => sfxEnabled && sfxVolume > 0,
    isMusicEnabled: () => musicEnabled && musicVolume > 0,
    setMusicVol(val01) {
      musicVolume = Math.max(0, Math.min(1, val01));
      musicEnabled = musicVolume > 0;
      if (musicEnabled) startMusic();
      else stopMusic();
      updateGains();
    },
    setSfxVol(val01) {
      sfxVolume = Math.max(0, Math.min(1, val01));
      sfxEnabled = sfxVolume > 0;
      updateGains();
    },
    toggleSfx() {
      sfxEnabled = !sfxEnabled;
      if (sfxEnabled && sfxVolume === 0) sfxVolume = 0.75;
      updateGains();
      return sfxEnabled;
    },
    toggleMusic() {
      musicEnabled = !musicEnabled;
      if (musicEnabled && musicVolume === 0) musicVolume = 0.65;
      if (musicEnabled) startMusic();
      else stopMusic();
      updateGains();
      return musicEnabled;
    },
    btnHover() {
      playTone(720, 'sine', 0.045, 0.055, 960);
    },
    btnClick() {
      playTone(360, 'triangle', 0.06, 0.12, 660);
      setTimeout(() => playTone(980, 'sine', 0.055, 0.065, 760), 25);
    },
    switchClank() {
      playTone(280, 'triangle', 0.08, 0.14, 540);
      setTimeout(() => playTone(620, 'sine', 0.09, 0.12, 420), 40);
    },
    boing() {
      playTone(280, 'sine', 0.18, 0.15, 740);
    },
    windZip() {
      playTone(340, 'triangle', 0.14, 0.12, 860);
    },
    bobbinLock() {
      playTone(587.33, 'sine', 0.14, 0.15);
      setTimeout(() => playTone(880, 'triangle', 0.19, 0.14), 65);
    },
    funnyBonk() {
      playTone(230, 'sawtooth', 0.11, 0.14, 110);
      setTimeout(() => playTone(160, 'triangle', 0.14, 0.14, 85), 55);
    },
    victory() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, i) => setTimeout(() => playTone(n, 'triangle', 0.28, 0.16), i * 85));
    }
  };
})();

/* =========================================================
   BRIGHTNESS & AUDIO ADJUST PANEL HANDLERS
   ========================================================= */
function applySettingsToUI() {
  document.documentElement.style.setProperty('--app-brightness', (userSettings.brightness / 100).toFixed(2));

  document.getElementById('slider-brightness').value = userSettings.brightness;
  document.getElementById('val-brightness').textContent = `${userSettings.brightness}%`;

  document.getElementById('slider-music').value = userSettings.musicVol;
  document.getElementById('val-music').textContent = `${userSettings.musicVol}%`;

  document.getElementById('slider-sfx').value = userSettings.sfxVol;
  document.getElementById('val-sfx').textContent = `${userSettings.sfxVol}%`;

  syncAudioButtons();
}

function syncAudioButtons() {
  const mOn = SoundFX.isMusicEnabled();
  const sOn = SoundFX.isSfxEnabled();
  document.getElementById('hub-music-btn').textContent = mOn ? '🎵 Music: ON' : '🔇 Music: OFF';
  document.getElementById('game-music-btn').textContent = mOn ? '🎵 Music' : '🔇 Music';
  document.getElementById('panel-music-btn').textContent = mOn ? '🔇 Mute Music' : '🎵 Unmute';

  document.getElementById('hub-sound-btn').textContent = sOn ? '🔊 SFX: ON' : '🔇 SFX: OFF';
  document.getElementById('game-sound-btn').textContent = sOn ? '🔊 SFX' : '🔇 Muted';
}

function toggleSettingsPanel(forceState) {
  const panel = document.getElementById('settings-panel');
  if (typeof forceState === 'boolean') {
    panel.classList.toggle('open', forceState);
  } else {
    panel.classList.toggle('open');
  }
}

function setBrightness(val) {
  userSettings.brightness = Math.max(50, Math.min(125, Number(val)));
  saveUserSettings();
  applySettingsToUI();
}

function stepBrightness(delta) {
  setBrightness(userSettings.brightness + delta);
}

function setMusicVolume(val) {
  userSettings.musicVol = Math.max(0, Math.min(100, Number(val)));
  SoundFX.setMusicVol(userSettings.musicVol / 100);
  saveUserSettings();
  applySettingsToUI();
}

function stepMusicVol(delta) {
  setMusicVolume(userSettings.musicVol + delta);
}

function setSfxVolume(val) {
  userSettings.sfxVol = Math.max(0, Math.min(100, Number(val)));
  SoundFX.setSfxVol(userSettings.sfxVol / 100);
  saveUserSettings();
  applySettingsToUI();
}

function stepSfxVol(delta) {
  setSfxVolume(userSettings.sfxVol + delta);
}

function resetDisplayAudio() {
  userSettings = { ...DEFAULT_SETTINGS };
  SoundFX.setMusicVol(userSettings.musicVol / 100);
  SoundFX.setSfxVol(userSettings.sfxVol / 100);
  saveUserSettings();
  applySettingsToUI();
}

function toggleSound() {
  const on = SoundFX.toggleSfx();
  userSettings.sfxVol = on ? Math.max(userSettings.sfxVol, 75) : 0;
  saveUserSettings();
  applySettingsToUI();
}

function toggleMusic() {
  const on = SoundFX.toggleMusic();
  userSettings.musicVol = on ? Math.max(userSettings.musicVol, 65) : 0;
  saveUserSettings();
  applySettingsToUI();
}

// Close settings panel when clicking outside of it
document.addEventListener('pointerdown', e => {
  const dock = document.querySelector('.settings-dock');
  const panel = document.getElementById('settings-panel');
  if (panel.classList.contains('open') && !dock.contains(e.target) && !e.target.closest('[onclick*="toggleSettingsPanel"]')) {
    panel.classList.remove('open');
  }
});

// Press M to toggle the foundry soundtrack.
window.addEventListener('keydown', event => {
  const tag = event.target && event.target.tagName;
  if (event.key === 'Escape') {
    document.getElementById('settings-panel').classList.remove('open');
    document.querySelectorAll('.modal-backdrop.open').forEach(modal => modal.classList.remove('open'));
  }
  const isEditing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);
  if (!event.ctrlKey && !event.altKey && !event.metaKey && event.key === '?' && !isEditing) openHowToPlay();
  if (!event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === 'm' && !isEditing) toggleMusic();
});

// Unlock audio on first click or key press
let audioUnlocked = false;
function unlockAudioOnce() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  SoundFX.init();
  if (SoundFX.isMusicEnabled()) SoundFX.startMusic();
}
window.addEventListener('pointerdown', unlockAudioOnce, { once: true });
window.addEventListener('keydown', unlockAudioOnce, { once: true });

// Global Button Hover/Click Sounds + Colorful Sparks
let lastHoverBtn = null;
document.addEventListener('pointerover', e => {
  const target = e.target.closest('.btn, .tab-btn, .mini-adj-btn, .phase-card:not(.locked)');
  if (target && target !== lastHoverBtn && !target.disabled) {
    lastHoverBtn = target;
    SoundFX.btnHover();
  } else if (!target) {
    lastHoverBtn = null;
  }
});

document.addEventListener('click', e => {
  const target = e.target.closest('.btn, .tab-btn, .mini-adj-btn, .phase-card:not(.locked)');
  if (target && !target.disabled) {
    SoundFX.btnClick();
    const sparkColor = target.classList.contains('btn-cyan') ? '#14e3c5' : '#f5c451';
    spawnUIEmbers(e.clientX, e.clientY, sparkColor, 14);
  }
});

/* =========================================================
   DIRECTION & REFLECTION MATH (EXACT 8-WAY GRID)
   ========================================================= */
const DIRS = {
  0:   { dx:  1, dy:  0, name: 'E'  },
  45:  { dx:  1, dy:  1, name: 'SE' },
  90:  { dx:  0, dy:  1, name: 'S'  },
  135: { dx: -1, dy:  1, name: 'SW' },
  180: { dx: -1, dy:  0, name: 'W'  },
  225: { dx: -1, dy: -1, name: 'NW' },
  270: { dx:  0, dy: -1, name: 'N'  },
  315: { dx:  1, dy: -1, name: 'NE' }
};
const DIR_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

function reflectAngle(inAngle, mirrorAngle) {
  if (inAngle % 180 === mirrorAngle) return null;
  return ((2 * mirrorAngle - inAngle) % 360 + 360) % 360;
}

/* =========================================================
   FUNNY COMIC QUIPS
   ========================================================= */
const FUNNY_WIND_WORDS = ["WHEEE!", "SIZZLIN'!", "ZOOP!", "CRISPY!", "HOT SEAM!", "NICE!", "WOOHOO!"];
const FUNNY_BOUNCE_WORDS = ["BOING!", "RICOCHET!", "PING-PONG!", "BZZT!"];
const FUNNY_BONK_WORDS = ["BONK!", "OUCH! SLAG!", "NOPE!", "CLONK!"];
const FUNNY_WIN_QUIPS = [
  "Those bobbins are officially fabulous! 😎",
  "Grumpy slag couldn't stop your groove! 🔥",
  "Smooth like molten butter! 🧈✨",
  "Smelting Hall Champion vibes! 🏆"
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/* =========================================================
   10 HANDCRAFTED & MATHEMATICALLY VERIFIED PHASES
   ========================================================= */
const PHASES = [
  {
    id: 1,
    name: "Ignition Seam",
    tag: "Basics • Straight Winding",
    cols: 7, rows: 6,
    spool: 10.0,
    star3: 2.5, star2: 1.0,
    briefing: "Aim East to zip onto the first cheeky bobbin, then North to finish the Ignition Seam!",
    start: { x: 1, y: 4 },
    targets: [{ x: 5, y: 4 }, { x: 5, y: 1 }],
    mirrors: [],
    slag: [],
    coolingSlag: [],
    winds: [],
    switches: [],
    hintSteps: [
      { switchState: 0, dir: 0, text: "Aim East (E) to wind onto (5,4)." },
      { switchState: 0, dir: 270, text: "Aim North (N) to complete the seam at (5,1)." }
    ]
  },
  {
    id: 2,
    name: "Foundry Tailwind",
    tag: "Mint Wind Drafts",
    cols: 7, rows: 6,
    spool: 6.0,
    star3: 2.0, star2: 1.0,
    briefing: "Surf the mint-neon wind tunnels (0.5x spool cost) to finish with plenty of thread!",
    start: { x: 1, y: 1 },
    targets: [{ x: 5, y: 1 }, { x: 5, y: 4 }],
    mirrors: [],
    slag: [],
    coolingSlag: [],
    winds: [
      { x: 2, y: 1, dir: 0 }, { x: 3, y: 1, dir: 0 }, { x: 4, y: 1, dir: 0 }, { x: 5, y: 1, dir: 0 },
      { x: 5, y: 2, dir: 90 }, { x: 5, y: 3, dir: 90 }, { x: 5, y: 4, dir: 90 }
    ],
    switches: [],
    hintSteps: [
      { switchState: 0, dir: 0, text: "Ride the East (E) tailwind to (5,1)." },
      { switchState: 0, dir: 90, text: "Ride the South (S) tailwind to (5,4)." }
    ]
  },
  {
    id: 3,
    name: "Slag Crucible",
    tag: "Grumpy Slag Wall",
    cols: 7, rows: 6,
    spool: 7.0,
    star3: 2.5, star2: 1.0,
    briefing: "Grumpy slag blocks are hogging the middle! Weave diagonally right past them.",
    start: { x: 1, y: 3 },
    targets: [{ x: 3, y: 1 }, { x: 5, y: 3 }],
    mirrors: [],
    slag: [{ x: 2, y: 3 }, { x: 3, y: 3 }, { x: 4, y: 3 }],
    coolingSlag: [],
    winds: [],
    switches: [],
    hintSteps: [
      { switchState: 0, dir: 315, text: "Aim North-East (NE) to wind onto (3,1)." },
      { switchState: 0, dir: 45, text: "Aim South-East (SE) to reach (5,3)." }
    ]
  },
  {
    id: 4,
    name: "Mirror Forge (45°)",
    tag: "45° Neon Mirror",
    cols: 7, rows: 6,
    spool: 10.0,
    star3: 2.5, star2: 1.0,
    briefing: "Hit Space to spin the neon mirror +45°, then BOING your thread East -> North!",
    start: { x: 1, y: 4 },
    targets: [{ x: 5, y: 1 }],
    mirrors: [{ x: 5, y: 4, baseAngle: 90 }],
    slag: [{ x: 2, y: 3 }, { x: 3, y: 2 }, { x: 4, y: 1 }],
    coolingSlag: [],
    winds: [],
    switches: [{ x: 1, y: 1 }],
    hintSteps: [
      { switchState: 1, dir: 0, text: "Spin Mirrors once (+45°), then aim East (E) into the mirror!" }
    ]
  },
  {
    id: 5,
    name: "Twin Reflectors",
    tag: "Double Bounce!",
    cols: 8, rows: 6,
    spool: 12.0,
    star3: 2.5, star2: 1.0,
    briefing: "Spin both mirrors once (+45°) and launch a double ricochet across the top mint wind lane!",
    start: { x: 1, y: 4 },
    targets: [{ x: 6, y: 4 }],
    mirrors: [
      { x: 1, y: 1, baseAngle: 90 },
      { x: 6, y: 1, baseAngle: 0 }
    ],
    slag: [{ x: 3, y: 4 }, { x: 4, y: 4 }],
    coolingSlag: [],
    winds: [
      { x: 2, y: 1, dir: 0 }, { x: 3, y: 1, dir: 0 }, { x: 4, y: 1, dir: 0 }, { x: 5, y: 1, dir: 0 }
    ],
    switches: [{ x: 3, y: 2 }],
    hintSteps: [
      { switchState: 1, dir: 270, text: "Spin Mirrors once (+45°), then aim North (N) to bounce across both mirrors!" }
    ]
  },
  {
    id: 6,
    name: "Cooling Crusts",
    tag: "Sweating Lava Goo",
    cols: 8, rows: 6,
    spool: 11.5,
    star3: 2.5, star2: 1.0,
    briefing: "Sweating lava goo hardens after each move! Zip over '1' first, then '2' before they freeze grumpy!",
    start: { x: 1, y: 2 },
    targets: [{ x: 5, y: 2 }, { x: 5, y: 5 }, { x: 2, y: 5 }],
    mirrors: [],
    slag: [{ x: 2, y: 3 }, { x: 3, y: 4 }],
    coolingSlag: [
      { x: 3, y: 2, cooldown: 1 },
      { x: 5, y: 4, cooldown: 2 }
    ],
    winds: [
      { x: 2, y: 2, dir: 0 }, { x: 3, y: 2, dir: 0 }, { x: 4, y: 2, dir: 0 }
    ],
    switches: [],
    hintSteps: [
      { switchState: 0, dir: 0, text: "Aim East (E) immediately across the '1' cooling pool!" },
      { switchState: 0, dir: 90, text: "Aim South (S) across the '2' pool before it hardens." },
      { switchState: 0, dir: 180, text: "Aim West (W) to finish at (2,5)." }
    ]
  },
  {
    id: 7,
    name: "Crosswind Array",
    tag: "Tailwinds & Mirrors",
    cols: 8, rows: 6,
    spool: 11.0,
    star3: 2.5, star2: 1.0,
    briefing: "Spin mirrors +45° and ride the whole glowing mint wind roller-coaster!",
    start: { x: 1, y: 4 },
    targets: [{ x: 6, y: 4 }, { x: 3, y: 4 }],
    mirrors: [
      { x: 1, y: 1, baseAngle: 90 },
      { x: 6, y: 1, baseAngle: 0 }
    ],
    slag: [{ x: 2, y: 4 }],
    coolingSlag: [],
    winds: [
      { x: 1, y: 3, dir: 270 }, { x: 1, y: 2, dir: 270 }, { x: 1, y: 1, dir: 270 },
      { x: 2, y: 1, dir: 0 }, { x: 3, y: 1, dir: 0 }, { x: 4, y: 1, dir: 0 }, { x: 5, y: 1, dir: 0 },
      { x: 6, y: 2, dir: 90 }, { x: 6, y: 3, dir: 90 }, { x: 6, y: 4, dir: 90 },
      { x: 5, y: 4, dir: 180 }, { x: 4, y: 4, dir: 180 }
    ],
    switches: [{ x: 4, y: 2 }],
    hintSteps: [
      { switchState: 1, dir: 270, text: "Spin Mirrors once (+45°), then aim North (N) to ride the tailwinds to (6,4)." },
      { switchState: 1, dir: 180, text: "Aim West (W) with the tailwind to reach (3,4)." }
    ]
  },
  {
    id: 8,
    name: "Diagonal Loom",
    tag: "Diagonal Trickshot",
    cols: 8, rows: 7,
    spool: 12.0,
    star3: 2.5, star2: 1.0,
    briefing: "Rotate the top mirror to flat (0°) so a North-East trickshot bounces South-East!",
    start: { x: 1, y: 5 },
    targets: [{ x: 7, y: 5 }, { x: 4, y: 5 }],
    mirrors: [{ x: 4, y: 2, baseAngle: 135 }],
    slag: [{ x: 2, y: 5 }, { x: 3, y: 5 }, { x: 4, y: 3 }, { x: 4, y: 4 }],
    coolingSlag: [],
    winds: [],
    switches: [{ x: 1, y: 1 }],
    hintSteps: [
      { switchState: 1, dir: 315, text: "Spin Mirrors once (+45°), then aim North-East (NE) into the mirror!" },
      { switchState: 1, dir: 180, text: "Aim West (W) to complete the loom at (4,5)." }
    ]
  },
  {
    id: 9,
    name: "Sequential Toggle",
    tag: "Mid-Run Switching",
    cols: 9, rows: 7,
    spool: 14.0,
    star3: 2.5, star2: 1.0,
    briefing: "Zip the first move at +0° before the lava cools, THEN hit Space (+45°) for the second bounce!",
    start: { x: 1, y: 5 },
    targets: [{ x: 5, y: 1 }, { x: 7, y: 5 }],
    mirrors: [
      { x: 1, y: 1, baseAngle: 135 },
      { x: 7, y: 1, baseAngle: 0 }
    ],
    slag: [{ x: 3, y: 5 }, { x: 4, y: 5 }, { x: 5, y: 3 }],
    coolingSlag: [{ x: 3, y: 1, cooldown: 1 }],
    winds: [
      { x: 2, y: 1, dir: 0 }, { x: 3, y: 1, dir: 0 }, { x: 4, y: 1, dir: 0 },
      { x: 7, y: 2, dir: 90 }, { x: 7, y: 3, dir: 90 }, { x: 7, y: 4, dir: 90 }
    ],
    switches: [{ x: 4, y: 3 }],
    hintSteps: [
      { switchState: 0, dir: 270, text: "Keep Switch at +0° and aim North (N) to bounce onto (5,1)." },
      { switchState: 1, dir: 0, text: "Now Spin Mirrors once (+45°) and aim East (E) to bounce South to (7,5)!" }
    ]
  },
  {
    id: 10,
    name: "Grand Crucible Seam",
    tag: "Master Neon Finale",
    cols: 9, rows: 7,
    spool: 18.0,
    star3: 3.0, star2: 1.5,
    briefing: "Grand Finale! Mix +0° & +45° mirrors, mint winds, and sweating lava to wind all 4 cheeky bobbins!",
    start: { x: 1, y: 5 },
    targets: [{ x: 4, y: 1 }, { x: 7, y: 4 }, { x: 4, y: 4 }, { x: 4, y: 6 }],
    mirrors: [
      { x: 1, y: 1, baseAngle: 135 },
      { x: 7, y: 1, baseAngle: 0 }
    ],
    slag: [{ x: 2, y: 5 }, { x: 3, y: 5 }, { x: 5, y: 5 }, { x: 6, y: 5 }],
    coolingSlag: [
      { x: 1, y: 3, cooldown: 1 },
      { x: 6, y: 1, cooldown: 2 }
    ],
    winds: [
      { x: 1, y: 4, dir: 270 }, { x: 1, y: 3, dir: 270 }, { x: 1, y: 2, dir: 270 },
      { x: 5, y: 1, dir: 0 }, { x: 6, y: 1, dir: 0 },
      { x: 7, y: 2, dir: 90 }, { x: 7, y: 3, dir: 90 }
    ],
    switches: [{ x: 2, y: 3 }],
    hintSteps: [
      { switchState: 0, dir: 270, text: "At +0°, aim North (N) up the tailwind to bounce onto (4,1)." },
      { switchState: 1, dir: 0, text: "Spin Mirrors to +45°, then aim East (E) to bounce South onto (7,4)." },
      { switchState: 1, dir: 180, text: "Aim West (W) to wind onto (4,4)." },
      { switchState: 1, dir: 90, text: "Aim South (S) to complete the Grand Crucible Seam at (4,6)!" }
    ]
  }
];

/* =========================================================
   LOCALSTORAGE OPERATOR & PROGRESS PERSISTENCE
   ========================================================= */
const STORAGE_KEY = 'crucible_bobbin_operators_v1';
let authMode = 'login';
let currentUser = null;

function loadAllOperators() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveAllOperators(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function saveCurrentUser() {
  if (!currentUser) return;
  const ops = loadAllOperators();
  ops[currentUser.name] = currentUser;
  saveAllOperators(ops);
}

function switchAuthTab(mode) {
  authMode = mode;
  document.getElementById('tab-login').classList.toggle('active', mode === 'login');
  document.getElementById('tab-register').classList.toggle('active', mode === 'register');
  document.getElementById('auth-submit-btn').textContent =
    mode === 'login' ? '🔥 Enter Foundry Hall' : '🔥 Register & Enter Foundry';
  setAuthMsg('');
}

function setAuthMsg(msg, ok = false) {
  const el = document.getElementById('auth-msg');
  el.textContent = msg;
  el.className = 'auth-msg' + (ok ? ' ok' : '');
}

function handleAuthSubmit(e) {
  e.preventDefault();
  const name = document.getElementById('op-name').value.trim().toUpperCase();
  const pass = document.getElementById('op-pass').value.trim();

  if (name.length < 2) return setAuthMsg('Callsign must be at least 2 characters.');
  if (!/^[A-Z0-9_-]+$/.test(name)) return setAuthMsg('Use only letters, numbers, underscores, or hyphens in your callsign.');
  if (pass.length < 3) return setAuthMsg('Passcode must be at least 3 characters.');

  const ops = loadAllOperators();

  if (authMode === 'register') {
    if (ops[name]) return setAuthMsg('Operator callsign already exists. Please login.');
    ops[name] = { name, pass, unlocked: 1, stars: {}, score: 0 };
    saveAllOperators(ops);
    currentUser = ops[name];
    setAuthMsg('Operator registered! Warming up the furnace...', true);
    setTimeout(() => showScreen('hub-screen'), 350);
  } else {
    if (!ops[name]) return setAuthMsg('Operator not found. Switch to Register New.');
    if (ops[name].pass !== pass) return setAuthMsg('Incorrect passcode.');
    currentUser = ops[name];
    setAuthMsg('Access granted! Let’s roll!', true);
    setTimeout(() => showScreen('hub-screen'), 250);
  }
}

function quickDemoLogin() {
  const ops = loadAllOperators();
  if (!ops['DEMO_FORGE']) {
    ops['DEMO_FORGE'] = { name: 'DEMO_FORGE', pass: 'demo', unlocked: 1, stars: {}, score: 0 };
    saveAllOperators(ops);
  }
  currentUser = ops['DEMO_FORGE'];
  showScreen('hub-screen');
}

function logoutOperator() {
  currentUser = null;
  document.getElementById('op-pass').value = '';
  setAuthMsg('');
  showScreen('login-screen');
}

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  if (id === 'hub-screen') renderHub();
  if (id === 'game-screen') resizeGameCanvas();
}

/* =========================================================
   HUB / 10-PHASE MISSION MAP RENDERING
   ========================================================= */
function renderHub() {
  if (!currentUser) return;
  document.getElementById('hub-op-name').textContent = currentUser.name;
  document.getElementById('hub-avatar').textContent = currentUser.name.charAt(0);

  const totalStars = Object.values(currentUser.stars || {}).reduce((a, b) => a + b, 0);
  document.getElementById('hub-stars').textContent = totalStars;
  document.getElementById('hub-score').textContent = currentUser.score || 0;

  const unlockAll = document.getElementById('unlock-all-toggle').checked;
  const grid = document.getElementById('phase-grid');
  grid.innerHTML = '';

  const highestUnlocked = currentUser.unlocked || 1;

  PHASES.forEach(p => {
    const isUnlocked = unlockAll || p.id <= highestUnlocked;
    const earned = (currentUser.stars && currentUser.stars[p.id]) || 0;
    const isNext = p.id === highestUnlocked && earned === 0;

    const card = document.createElement('div');
    card.className = `phase-card ${!isUnlocked ? 'locked' : ''} ${earned > 0 ? 'completed' : ''} ${isNext ? 'current-next' : ''}`;
    card.innerHTML = `
      <div class="phase-num">PHASE ${String(p.id).padStart(2, '0')} ${isNext ? '• PLAY!' : ''}</div>
      <div class="phase-name">${p.name}</div>
      <div class="phase-tag">${p.tag}</div>
      <div class="stars-row">
        ${[1, 2, 3].map(s => `<span class="${s <= earned ? 'star-on' : 'star-off'}">★</span>`).join('')}
        ${!isUnlocked ? '<span style="float:right; font-size:0.85rem;">🔒</span>' : ''}
      </div>
    `;
    if (isUnlocked) {
      card.onclick = () => startPhase(p.id);
    }
    grid.appendChild(card);
  });
}

/* =========================================================
   GAMEPLAY STATE & ENGINE
   ========================================================= */
let state = null;
let hoverDir = null;
let hoverPreview = null;
let hintHighlightDir = null;
let animTime = 0;
let sparks = [];
let floatingTexts = [];
let shakeAmount = 0;

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
let layout = { tileSize: 64, offsetX: 0, offsetY: 0 };

function startPhase(phaseId) {
  const phase = PHASES.find(p => p.id === phaseId);
  if (!phase) return;

  state = {
    phase,
    currentPos: { ...phase.start },
    woundTargets: new Set(),
    segments: [],
    spoolRemaining: phase.spool,
    switchState: 0,
    visualMirrorOffset: 0,
    coolingSlag: phase.coolingSlag.map(c => ({ ...c })),
    moves: 0,
    combo: 0,
    bestCombo: currentUser ? (currentUser.bestCombo || 0) : 0,
    history: [],
    ended: false
  };

  hoverDir = null;
  hoverPreview = null;
  hintHighlightDir = null;
  floatingTexts = [];
  shakeAmount = 0;
  document.getElementById('hud-hint-text').textContent = '';

  showScreen('game-screen');
  updateHUD();
}

function resetPhase() {
  if (!state) return;
  SoundFX.switchClank();
  startPhase(state.phase.id);
}

function returnToHub() {
  closeModal('result-modal');
  showScreen('hub-screen');
}

function updateHUD() {
  if (!state) return;
  const p = state.phase;
  document.getElementById('hud-phase-title').textContent = `Phase ${p.id}: ${p.name}`;
  document.getElementById('hud-bobbins').textContent =
    `Bobbins Wound: ${state.woundTargets.size} / ${p.targets.length}`;
  document.getElementById('hud-spool-text').textContent =
    `${state.spoolRemaining.toFixed(1)}m / ${p.spool.toFixed(1)}m`;

  const pct = Math.max(0, Math.min(100, (state.spoolRemaining / p.spool) * 100));
  const fill = document.getElementById('hud-spool-fill');
  fill.style.width = pct + '%';
  fill.style.background = pct < 25
    ? 'linear-gradient(90deg, #ff2e63, #f97316, #ff2e63)'
    : 'linear-gradient(90deg, #ec4899, #f97316, #f5c451, #14e3c5, #ec4899)';

  document.getElementById('hud-switch-deg').textContent = `+${(state.switchState * 45) % 180}°`;
  document.getElementById('hud-moves').textContent = state.moves;
  let comboEl = document.getElementById('hud-combo');
  if (!comboEl) {
    comboEl = document.createElement('div');
    comboEl.id = 'hud-combo';
    comboEl.className = 'chip chip-glow';
    document.querySelector('.hud-right-stats').appendChild(comboEl);
  }
  comboEl.textContent = `COMBO x${state.combo} · BEST x${state.bestCombo}`;
  document.getElementById('hud-briefing').textContent = p.briefing;
}

function getWindAt(x, y) {
  return state.phase.winds.find(w => w.x === x && w.y === y) || null;
}

function getMirrorAt(x, y) {
  return state.phase.mirrors.find(m => m.x === x && m.y === y) || null;
}

function isSlagAt(x, y) {
  if (state.phase.slag.some(s => s.x === x && s.y === y)) return true;
  const dyn = state.coolingSlag.find(c => c.x === x && c.y === y);
  if (dyn && dyn.cooldown <= 0) return true;
  return false;
}

function getTargetIndexAt(x, y) {
  return state.phase.targets.findIndex(t => t.x === x && t.y === y);
}

/* =========================================================
   RAYCASTING & TRAJECTORY SIMULATION
   ========================================================= */
function simulateRay(startPos, startDir) {
  const p = state.phase;
  let cx = startPos.x;
  let cy = startPos.y;
  let dir = startDir;
  let bounces = 0;
  let totalCost = 0;
  const points = [{ x: cx, y: cy, stepCost: 0 }];
  const bouncePoints = [];
  let hitTargetIdx = -1;
  let blockedReason = null;

  for (let step = 0; step < 32; step++) {
    const d = DIRS[dir];
    const nx = cx + d.dx;
    const ny = cy + d.dy;

    if (nx < 0 || nx >= p.cols || ny < 0 || ny >= p.rows) {
      blockedReason = 'WALL';
      break;
    }

    if (isSlagAt(nx, ny)) {
      points.push({ x: nx, y: ny, stepCost: 1, blocked: true });
      blockedReason = 'GRUMPY SLAG!';
      break;
    }

    const wind = getWindAt(nx, ny);
    let stepCost = 1.0;
    let windType = 'neutral';
    if (wind) {
      if (wind.dir === dir) {
        stepCost = 0.5;
        windType = 'tail';
      } else if ((wind.dir + 180) % 360 === dir) {
        stepCost = 1.5;
        windType = 'head';
      }
    }

    totalCost += stepCost;
    points.push({ x: nx, y: ny, stepCost, windType });
    cx = nx;
    cy = ny;

    const mirror = getMirrorAt(cx, cy);
    if (mirror) {
      const mAngle = (mirror.baseAngle + state.switchState * 45) % 180;
      const nextDir = reflectAngle(dir, mAngle);
      if (nextDir === null) {
        blockedReason = 'MIRROR EDGE';
        break;
      }
      bouncePoints.push({ x: cx, y: cy });
      dir = nextDir;
      bounces++;
      if (bounces > 8) {
        blockedReason = 'LOOP';
        break;
      }
      continue;
    }

    const tIdx = getTargetIndexAt(cx, cy);
    if (tIdx !== -1 && !state.woundTargets.has(tIdx)) {
      hitTargetIdx = tIdx;
      break;
    }
  }

  const valid = hitTargetIdx !== -1 && totalCost <= state.spoolRemaining + 1e-6;
  return {
    points,
    bouncePoints,
    totalCost,
    hitTargetIdx,
    valid,
    blockedReason: hitTargetIdx !== -1 && !valid ? 'LOW SPOOL!' : blockedReason
  };
}

function addFloatingText(gx, gy, text, color = '#f5c451') {
  const c = tileCenter(gx, gy);
  floatingTexts.push({
    x: c.x,
    y: c.y - layout.tileSize * 0.35,
    vy: -36,
    text,
    color,
    life: 1.05
  });
}

function executeWind(dir) {
  if (!state || state.ended) return;
  const sim = simulateRay(state.currentPos, dir);
  if (!sim.valid) {
    SoundFX.funnyBonk();
    shakeAmount = 7;
    const hitPt = sim.points[sim.points.length - 1] || state.currentPos;
    addFloatingText(hitPt.x, hitPt.y, pickRandom(FUNNY_BONK_WORDS), '#ff5c8a');
    spawnSparks(
      layout.offsetX + (hitPt.x + 0.5) * layout.tileSize,
      layout.offsetY + (hitPt.y + 0.5) * layout.tileSize,
      '#ff5c8a', 16
    );
    return;
  }

  state.history.push({
    currentPos: { ...state.currentPos },
    woundTargets: new Set(state.woundTargets),
    segments: state.segments.map(s => ({ ...s })),
    spoolRemaining: state.spoolRemaining,
    switchState: state.switchState,
    coolingSlag: state.coolingSlag.map(c => ({ ...c })),
    moves: state.moves,
    combo: state.combo
  });

  state.segments.push({ points: sim.points, cost: sim.totalCost });
  state.spoolRemaining = Math.max(0, +(state.spoolRemaining - sim.totalCost).toFixed(2));
  state.woundTargets.add(sim.hitTargetIdx);
  const lastPt = sim.points[sim.points.length - 1];
  state.currentPos = { x: lastPt.x, y: lastPt.y };
  state.moves++;
  state.combo++;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  hintHighlightDir = null;
  document.getElementById('hud-hint-text').textContent = '';

  let anyCooled = false;
  state.coolingSlag.forEach(c => {
    if (c.cooldown > 0) {
      c.cooldown--;
      if (c.cooldown === 0) {
        anyCooled = true;
        addFloatingText(c.x, c.y, 'FROZEN! 😤', '#c4b5fd');
      }
    }
  });

  SoundFX.windZip();
  if (sim.bouncePoints.length > 0) {
    setTimeout(() => SoundFX.boing(), 55);
    sim.bouncePoints.forEach(bp => {
      addFloatingText(bp.x, bp.y, pickRandom(FUNNY_BOUNCE_WORDS), '#ec4899');
    });
  }
  setTimeout(() => SoundFX.bobbinLock(), 95);
  if (anyCooled) setTimeout(() => SoundFX.funnyBonk(), 165);

  addFloatingText(lastPt.x, lastPt.y, pickRandom(FUNNY_WIND_WORDS), '#14e3c5');
  shakeAmount = 4;
  spawnSparks(
    layout.offsetX + (lastPt.x + 0.5) * layout.tileSize,
    layout.offsetY + (lastPt.y + 0.5) * layout.tileSize,
    '#f5c451', 24
  );

  updateHUD();
  checkPhaseOutcome();
}

function toggleMirrorSwitch() {
  if (!state || state.ended) return;
  state.switchState = (state.switchState + 1) % 4;
  SoundFX.switchClank();

  state.phase.mirrors.forEach(m => {
    addFloatingText(m.x, m.y, 'SPIN +45°!', '#22d3ee');
    spawnSparks(
      layout.offsetX + (m.x + 0.5) * layout.tileSize,
      layout.offsetY + (m.y + 0.5) * layout.tileSize,
      '#ec4899', 14
    );
  });

  if (hoverDir !== null) {
    hoverPreview = simulateRay(state.currentPos, hoverDir);
  }
  updateHUD();
}

function undoMove() {
  if (!state || state.history.length === 0) return;
  const prev = state.history.pop();
  state.currentPos = prev.currentPos;
  state.woundTargets = prev.woundTargets;
  state.segments = prev.segments;
  state.spoolRemaining = prev.spoolRemaining;
  state.switchState = prev.switchState;
  state.coolingSlag = prev.coolingSlag;
  state.moves = prev.moves;
  state.combo = prev.combo || 0;
  state.ended = false;
  closeModal('result-modal');
  SoundFX.switchClank();
  addFloatingText(state.currentPos.x, state.currentPos.y, 'REWIND! ⏪', '#a855f7');
  updateHUD();
}

function showHint() {
  if (!state || state.ended) return;
  const step = state.phase.hintSteps[state.moves] || state.phase.hintSteps[state.phase.hintSteps.length - 1];
  if (!step) return;
  hintHighlightDir = step.dir;
  document.getElementById('hud-hint-text').textContent = `💡 HINT: ${step.text}`;
}

function checkPhaseOutcome() {
  const p = state.phase;

  if (state.woundTargets.size === p.targets.length) {
    state.ended = true;
    SoundFX.victory();

    ['#f5c451', '#ec4899', '#14e3c5', '#f97316', '#a855f7'].forEach((col, i) => {
      spawnUIEmbers(window.innerWidth * (0.2 + i * 0.15), window.innerHeight * 0.45, col, 24);
    });

    let stars = 1;
    if (state.spoolRemaining >= p.star3) stars = 3;
    else if (state.spoolRemaining >= p.star2) stars = 2;

    if (currentUser) {
      const prevStars = (currentUser.stars && currentUser.stars[p.id]) || 0;
      if (stars > prevStars) currentUser.stars[p.id] = stars;
      currentUser.bestCombo = Math.max(currentUser.bestCombo || 0, state.bestCombo);
      const comboBonus = state.combo * 75;
      currentUser.score = (currentUser.score || 0) + Math.round(500 * stars + state.spoolRemaining * 50 + comboBonus);
      if (p.id >= (currentUser.unlocked || 1) && p.id < PHASES.length) {
        currentUser.unlocked = p.id + 1;
      }
      saveCurrentUser();
    }

    const isFinale = p.id === PHASES.length;
    openResultModal(
      isFinale ? '🏆 GRAND CRUCIBLE MASTER!' : `🎉 Phase ${p.id} Cleared!`,
      '★'.repeat(stars) + '☆'.repeat(3 - stars),
      `${pickRandom(FUNNY_WIN_QUIPS)}\nSpool left: ${state.spoolRemaining.toFixed(1)}m • Moves: ${state.moves}`,
      [
        !isFinale
          ? { label: `🔥 Next: Phase ${p.id + 1} ➔`, cls: 'btn-primary btn-glow-fire', fn: () => { closeModal('result-modal'); startPhase(p.id + 1); } }
          : { label: '🔥 Replay Finale', cls: 'btn-primary btn-glow-fire', fn: () => { closeModal('result-modal'); resetPhase(); } },
        { label: '🗺 Phase Map', cls: '', fn: returnToHub }
      ]
    );
    return;
  }

  let anyValid = false;
  for (let sw = 0; sw < 4; sw++) {
    const saved = state.switchState;
    state.switchState = sw;
    for (const a of DIR_ANGLES) {
      if (simulateRay(state.currentPos, a).valid) {
        anyValid = true;
        break;
      }
    }
    state.switchState = saved;
    if (anyValid) break;
  }

  if (!anyValid) {
    state.ended = true;
    SoundFX.funnyBonk();
    shakeAmount = 8;
    openResultModal(
      '😅 Oops! Spool Tangled!',
      '💨',
      'No reachable bobbins left in your spool budget! Hit Undo or try a fresh spin.',
      [
        { label: '↩ Undo Move', cls: 'btn-cyan btn-glow-cyan', fn: undoMove },
        { label: '🔥 Retry Phase', cls: 'btn-primary btn-glow-fire', fn: () => { closeModal('result-modal'); resetPhase(); } }
      ]
    );
  }
}

/* =========================================================
   MODALS
   ========================================================= */
function openResultModal(title, starsStr, desc, actions) {
  document.getElementById('res-title').textContent = title;
  document.getElementById('res-stars').textContent = starsStr;
  document.getElementById('res-desc').textContent = desc;
  const wrap = document.getElementById('res-actions');
  wrap.innerHTML = '';
  actions.forEach(a => {
    const btn = document.createElement('button');
    btn.className = 'btn ' + (a.cls || '');
    btn.textContent = a.label;
    btn.onclick = a.fn;
    wrap.appendChild(btn);
  });
  document.getElementById('result-modal').classList.add('open');
}

function openHowToPlay() {
  const modal = document.getElementById('how-modal');
  modal.classList.add('open');
  const heading = modal.querySelector('h3');
  if (heading) heading.focus();
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

document.getElementById('how-modal').addEventListener('click', event => {
  if (event.target.id === 'how-modal') closeModal('how-modal');
});

/* =========================================================
   INPUT HANDLING (MOUSE, TOUCH, KEYBOARD)
   ========================================================= */
function getGridFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  const mx = clientX - rect.left;
  const my = clientY - rect.top;
  const gx = Math.floor((mx - layout.offsetX) / layout.tileSize);
  const gy = Math.floor((my - layout.offsetY) / layout.tileSize);
  return { mx, my, gx, gy };
}

function computeAimDirection(mx, my) {
  if (!state) return null;
  const cx = layout.offsetX + (state.currentPos.x + 0.5) * layout.tileSize;
  const cy = layout.offsetY + (state.currentPos.y + 0.5) * layout.tileSize;
  const dx = mx - cx;
  const dy = my - cy;
  if (Math.hypot(dx, dy) < layout.tileSize * 0.25) return null;
  let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return (Math.round(deg / 45) * 45) % 360;
}

canvas.addEventListener('mousemove', e => {
  if (!state || state.ended) return;
  const { mx, my } = getGridFromEvent(e);
  hoverDir = computeAimDirection(mx, my);
  hoverPreview = hoverDir !== null ? simulateRay(state.currentPos, hoverDir) : null;
});

canvas.addEventListener('mouseleave', () => {
  hoverDir = null;
  hoverPreview = null;
});

canvas.addEventListener('click', e => {
  if (!state || state.ended) return;
  const { mx, my, gx, gy } = getGridFromEvent(e);

  if (state.phase.switches.some(s => s.x === gx && s.y === gy)) {
    toggleMirrorSwitch();
    return;
  }

  const dir = computeAimDirection(mx, my);
  if (dir !== null) executeWind(dir);
});

canvas.addEventListener('touchstart', e => {
  if (!state || state.ended) return;
  const { mx, my, gx, gy } = getGridFromEvent(e);
  if (state.phase.switches.some(s => s.x === gx && s.y === gy)) {
    toggleMirrorSwitch();
    return;
  }
  hoverDir = computeAimDirection(mx, my);
  hoverPreview = hoverDir !== null ? simulateRay(state.currentPos, hoverDir) : null;
}, { passive: true });

canvas.addEventListener('touchend', () => {
  if (!state || state.ended) return;
  if (hoverDir !== null) executeWind(hoverDir);
});

window.addEventListener('keydown', e => {
  if (!document.getElementById('game-screen').classList.contains('active')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    toggleMirrorSwitch();
  } else if (e.key === 'z' || e.key === 'Z') {
    undoMove();
  } else if (e.key === 'r' || e.key === 'R') {
    resetPhase();
  } else if (e.key === 'h' || e.key === 'H') {
    showHint();
  } else if (e.key === 'Enter' && hoverDir !== null) {
    executeWind(hoverDir);
  } else {
    const keyMap = {
      ArrowRight: 0, d: 0, D: 0,
      ArrowDown: 90, s: 90, S: 90,
      ArrowLeft: 180, a: 180, A: 180,
      ArrowUp: 270, w: 270, W: 270,
      e: 315, E: 315,
      q: 225, Q: 225,
      c: 45, C: 45
    };
    if (keyMap[e.key] !== undefined) {
      e.preventDefault();
      hoverDir = keyMap[e.key];
      hoverPreview = simulateRay(state.currentPos, hoverDir);
    }
  }
});

/* =========================================================
   VIBRANT PLAYFUL CANVAS RENDERING & FUNNY CHARACTERS
   ========================================================= */
function resizeGameCanvas() {
  const stage = document.getElementById('canvas-stage');
  const dpr = window.devicePixelRatio || 1;
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (state) {
    const pad = 24;
    const ts = Math.floor(Math.min((w - pad * 2) / state.phase.cols, (h - pad * 2) / state.phase.rows));
    layout.tileSize = Math.max(36, ts);
    layout.offsetX = Math.floor((w - layout.tileSize * state.phase.cols) / 2);
    layout.offsetY = Math.floor((h - layout.tileSize * state.phase.rows) / 2);
  }
}

window.addEventListener('resize', resizeGameCanvas);

function spawnSparks(x, y, color, count) {
  const palette = [color, '#f5c451', '#ec4899', '#14e3c5'];
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 1.6 + Math.random() * 4.5;
    sparks.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 1,
      size: 2 + Math.random() * 2.5,
      color: palette[i % palette.length]
    });
  }
}

function tileCenter(gx, gy) {
  return {
    x: layout.offsetX + (gx + 0.5) * layout.tileSize,
    y: layout.offsetY + (gy + 0.5) * layout.tileSize
  };
}

function drawGame(dt) {
  if (!state) return;
  const p = state.phase;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const ts = layout.tileSize;

  const targetOffset = state.switchState * 45;
  let diff = targetOffset - state.visualMirrorOffset;
  if (diff < -90) diff += 180;
  if (diff > 90) diff -= 180;
  state.visualMirrorOffset += diff * Math.min(1, dt * 14);

  ctx.clearRect(0, 0, w, h);

  ctx.save();
  if (shakeAmount > 0.2) {
    const sx = (Math.random() - 0.5) * shakeAmount;
    const sy = (Math.random() - 0.5) * shakeAmount;
    ctx.translate(sx, sy);
    shakeAmount *= Math.pow(0.05, dt);
  } else {
    shakeAmount = 0;
  }

  // 1. Cosmic-Plum Arcade Foundry Grid
  for (let y = 0; y < p.rows; y++) {
    for (let x = 0; x < p.cols; x++) {
      const rx = layout.offsetX + x * ts;
      const ry = layout.offsetY + y * ts;
      ctx.fillStyle = (x + y) % 2 === 0 ? '#231a45' : '#1c1438';
      ctx.beginPath();
      ctx.roundRect(rx + 2, ry + 2, ts - 4, ts - 4, 7);
      ctx.fill();
      ctx.strokeStyle = '#382a68';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  // 2. Mint Thermal Wind Drafts
  p.winds.forEach(wind => {
    const c = tileCenter(wind.x, wind.y);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate((wind.dir * Math.PI) / 180);
    ctx.fillStyle = 'rgba(20, 227, 197, 0.14)';
    ctx.beginPath();
    ctx.roundRect(-ts * 0.44, -ts * 0.44, ts * 0.88, ts * 0.88, 8);
    ctx.fill();

    const shift = ((animTime * 38) % (ts * 0.5)) - ts * 0.25;
    ctx.strokeStyle = '#14e3c5';
    ctx.shadowColor = '#14e3c5';
    ctx.shadowBlur = 6;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const ox = shift + i * (ts * 0.25);
      if (Math.abs(ox) < ts * 0.36) {
        ctx.beginPath();
        ctx.moveTo(ox - 5, -7);
        ctx.lineTo(ox + 4, 0);
        ctx.lineTo(ox - 5, 7);
        ctx.stroke();
      }
    }
    ctx.restore();
  });

  // 3. Static Grumpy Slag & Dynamic Sweating Lava Goo
  p.slag.forEach(s => drawSlagTile(s.x, s.y, 0));
  state.coolingSlag.forEach(c => drawSlagTile(c.x, c.y, c.cooldown));

  // 4. In-grid Neon Switch Button
  p.switches.forEach(sw => {
    const c = tileCenter(sw.x, sw.y);
    const pulse = 1 + Math.sin(animTime * 5) * 0.06;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#0e3a5c';
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, ts * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${Math.floor(ts * 0.22)}px Consolas`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('45°', 0, 0);
    ctx.restore();
  });

  // 5. Wound Glowing Neon-Gold & Pink Thread Segments
  state.segments.forEach(seg => {
    ctx.save();
    ctx.strokeStyle = '#f97316';
    ctx.shadowColor = '#ec4899';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    seg.points.forEach((pt, idx) => {
      const c = tileCenter(pt.x, pt.y);
      if (idx === 0) ctx.moveTo(c.x, c.y);
      else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([10, 14]);
    ctx.lineDashOffset = -animTime * 48;
    ctx.stroke();
    ctx.restore();
  });

  // 6. Live Trajectory Preview Beam
  if (hoverPreview && !state.ended) {
    ctx.save();
    const color = hoverPreview.valid ? '#14e3c5' : '#ff5c8a';
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -animTime * 42;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    hoverPreview.points.forEach((pt, idx) => {
      const c = tileCenter(pt.x, pt.y);
      if (idx === 0) ctx.moveTo(c.x, c.y);
      else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.restore();

    const endPt = hoverPreview.points[hoverPreview.points.length - 1];
    const ec = tileCenter(endPt.x, endPt.y);
    const label = hoverPreview.valid
      ? `-${hoverPreview.totalCost.toFixed(1)}m`
      : (hoverPreview.blockedReason || 'NO TARGET');
    ctx.save();
    ctx.font = '900 12px Consolas';
    const tw = ctx.measureText(label).width + 16;
    ctx.fillStyle = hoverPreview.valid ? 'rgba(6, 95, 70, 0.96)' : 'rgba(190, 18, 60, 0.96)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(ec.x - tw / 2, ec.y - ts * 0.56, tw, 22, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, ec.x, ec.y - ts * 0.56 + 11);
    ctx.restore();
  }

  // 7. Hint Direction Arrow
  if (hintHighlightDir !== null && !state.ended) {
    const c = tileCenter(state.currentPos.x, state.currentPos.y);
    const rad = (hintHighlightDir * Math.PI) / 180;
    const pulse = 1 + Math.sin(animTime * 7) * 0.14;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(rad);
    ctx.strokeStyle = '#f5c451';
    ctx.shadowColor = '#f5c451';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ts * 0.36, 0);
    ctx.lineTo(ts * 0.82 * pulse, 0);
    ctx.lineTo(ts * 0.64 * pulse, -10);
    ctx.moveTo(ts * 0.82 * pulse, 0);
    ctx.lineTo(ts * 0.64 * pulse, 10);
    ctx.stroke();
    ctx.restore();
  }

  // 8. 45-Degree Neon Pink-Cyan Mirror Panels
  p.mirrors.forEach(m => {
    const c = tileCenter(m.x, m.y);
    const angle = ((m.baseAngle + state.visualMirrorOffset) * Math.PI) / 180;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(angle);
    ctx.shadowColor = '#ec4899';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#ec4899';
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-ts * 0.38, 0);
    ctx.lineTo(ts * 0.38, 0);
    ctx.stroke();

    ctx.shadowColor = '#22d3ee';
    ctx.strokeStyle = '#cffafe';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.restore();
  });

  // 9. Cheeky Bobbins (Start & Targets)
  drawBobbin(p.start.x, p.start.y, 'start');
  p.targets.forEach((t, idx) => {
    drawBobbin(t.x, t.y, state.woundTargets.has(idx) ? 'wound' : 'target');
  });

  // Active Bobbin Halo
  const ac = tileCenter(state.currentPos.x, state.currentPos.y);
  ctx.save();
  ctx.strokeStyle = '#14e3c5';
  ctx.shadowColor = '#14e3c5';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(ac.x, ac.y, ts * (0.38 + Math.sin(animTime * 6.5) * 0.04), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 10. Sparks
  for (let i = sparks.length - 1; i >= 0; i--) {
    const sp = sparks[i];
    sp.x += sp.vx;
    sp.y += sp.vy;
    sp.life -= dt * 2.0;
    if (sp.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    ctx.fillStyle = sp.color;
    ctx.shadowColor = sp.color;
    ctx.shadowBlur = 6;
    ctx.globalAlpha = sp.life;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  // 11. Funny Comic Floating Texts
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.y += ft.vy * dt;
    ft.life -= dt;
    if (ft.life <= 0) {
      floatingTexts.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = Math.min(1, ft.life * 1.3);
    ctx.font = `900 ${Math.max(14, Math.floor(ts * 0.28))}px 'Segoe UI', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#140c29';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  ctx.restore();
}

function drawSlagTile(gx, gy, cooldown) {
  const ts = layout.tileSize;
  const rx = layout.offsetX + gx * ts + 4;
  const ry = layout.offsetY + gy * ts + 4;
  const sz = ts - 8;
  const cx = rx + sz / 2;
  const cy = ry + sz / 2;

  ctx.save();
  if (cooldown <= 0) {
    ctx.fillStyle = '#42375e';
    ctx.strokeStyle = '#7e6fa8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(rx, ry, sz, sz, 11);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rx + sz * 0.14, ry + sz * 0.82);
    ctx.lineTo(rx + sz * 0.34, ry + sz * 0.68);
    ctx.lineTo(rx + sz * 0.25, ry + sz * 0.9);
    ctx.stroke();

    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - sz * 0.24, cy - sz * 0.14);
    ctx.lineTo(cx - sz * 0.08, cy - sz * 0.05);
    ctx.moveTo(cx + sz * 0.24, cy - sz * 0.14);
    ctx.lineTo(cx + sz * 0.08, cy - sz * 0.05);
    ctx.stroke();

    ctx.fillStyle = '#f5c451';
    ctx.beginPath();
    ctx.arc(cx - sz * 0.15, cy + sz * 0.02, 2.6, 0, Math.PI * 2);
    ctx.arc(cx + sz * 0.15, cy + sz * 0.02, 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fda4af';
    ctx.beginPath();
    ctx.arc(cx, cy + sz * 0.26, sz * 0.13, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else {
    const wobble = Math.sin(animTime * 6 + gx) * 2.2;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.32)';
    ctx.strokeStyle = '#f59e0b';
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(rx + wobble * 0.4, ry - wobble * 0.4, sz - wobble * 0.8, sz + wobble * 0.8, 13);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(rx + sz * 0.82, ry + sz * 0.22 + Math.sin(animTime * 8) * 2, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff';
    ctx.font = `900 ${Math.floor(ts * 0.38)}px Consolas`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(cooldown), cx, cy + 1);
  }
  ctx.restore();
}

function drawBobbin(gx, gy, kind) {
  const c = tileCenter(gx, gy);
  const bob = kind === 'target' ? Math.sin(animTime * 5 + gx + gy) * 2.5 : 0;
  const r = layout.tileSize * 0.28;
  const isActive = state && state.currentPos.x === gx && state.currentPos.y === gy;

  ctx.save();
  ctx.translate(c.x, c.y + bob);

  if (kind === 'target') {
    const ringR = r + 5 + Math.sin(animTime * 5 + gx) * 3;
    ctx.strokeStyle = 'rgba(236, 72, 153, 0.48)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  if (kind === 'target') {
    ctx.fillStyle = '#ec4899';
    ctx.strokeStyle = '#fce7f3';
    ctx.lineWidth = 2.8;
    ctx.shadowColor = '#ec4899';
    ctx.shadowBlur = 10;
  } else if (kind === 'wound') {
    ctx.fillStyle = '#14e3c5';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = '#14e3c5';
    ctx.shadowBlur = 10;
  } else {
    ctx.fillStyle = '#f5c451';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 12;
  }
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  const eyeOffX = r * 0.34;
  const eyeOffY = -r * 0.1;

  if (kind === 'wound' && !isActive) {
    ctx.strokeStyle = '#140c29';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    [-1, 1].forEach(side => {
      ctx.beginPath();
      ctx.arc(side * eyeOffX, eyeOffY + 2, r * 0.16, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(0, r * 0.12, r * 0.24, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else {
    let lookX = 0;
    let lookY = 0;
    if (isActive && hoverDir !== null) {
      const rad = (hoverDir * Math.PI) / 180;
      lookX = Math.cos(rad) * 2.4;
      lookY = Math.sin(rad) * 2.4;
    } else if (state) {
      const dx = state.currentPos.x - gx;
      const dy = state.currentPos.y - gy;
      const d = Math.hypot(dx, dy) || 1;
      lookX = (dx / d) * 2;
      lookY = (dy / d) * 2;
    }

    [-1, 1].forEach(side => {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(side * eyeOffX, eyeOffY, r * 0.22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#140c29';
      ctx.beginPath();
      ctx.arc(side * eyeOffX + lookX, eyeOffY + lookY, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.strokeStyle = '#140c29';
    ctx.fillStyle = '#140c29';
    ctx.lineWidth = 2;
    if (kind === 'target') {
      ctx.beginPath();
      ctx.arc(0, r * 0.3, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, r * 0.15, r * 0.22, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/* =========================================================
   NEON AMBIENT EMBERS + INTERACTIVE CLICK SPARKS
   ========================================================= */
const emberCanvas = document.getElementById('ember-bg');
const eCtx = emberCanvas.getContext('2d');
const EMBER_COLORS = [
  'rgba(245, 196, 81, 0.72)',
  'rgba(249, 115, 22, 0.68)',
  'rgba(236, 72, 153, 0.62)',
  'rgba(20, 227, 197, 0.6)'
];
const embers = Array.from({ length: 54 }, () => ({
  x: Math.random() * window.innerWidth,
  y: Math.random() * window.innerHeight,
  r: 1.2 + Math.random() * 2.4,
  vy: 0.5 + Math.random() * 1.4,
  vx: (Math.random() - 0.5) * 0.6,
  color: EMBER_COLORS[Math.floor(Math.random() * EMBER_COLORS.length)]
}));
const uiSparks = [];

function spawnUIEmbers(x, y, color, count) {
  const colors = [color, '#f5c451', '#ec4899', '#14e3c5'];
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 2.0 + Math.random() * 5.0;
    uiSparks.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 1.5,
      life: 1,
      r: 1.6 + Math.random() * 2.4,
      color: colors[i % colors.length]
    });
  }
}

function resizeEmbers() {
  emberCanvas.width = window.innerWidth;
  emberCanvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeEmbers);
resizeEmbers();

let lastTime = performance.now();
function mainLoop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  animTime += dt;

  eCtx.clearRect(0, 0, emberCanvas.width, emberCanvas.height);
  embers.forEach(em => {
    em.y -= em.vy;
    em.x += em.vx + Math.sin(animTime * 2.4 + em.y * 0.012) * 0.3;
    if (em.y < -12) {
      em.y = emberCanvas.height + 12;
      em.x = Math.random() * emberCanvas.width;
    }
    eCtx.fillStyle = em.color;
    eCtx.shadowColor = em.color;
    eCtx.shadowBlur = 7;
    eCtx.beginPath();
    eCtx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
    eCtx.fill();
  });

  for (let i = uiSparks.length - 1; i >= 0; i--) {
    const sp = uiSparks[i];
    sp.x += sp.vx;
    sp.y += sp.vy;
    sp.vy += 0.08;
    sp.life -= dt * 1.8;
    if (sp.life <= 0) {
      uiSparks.splice(i, 1);
      continue;
    }
    eCtx.globalAlpha = sp.life;
    eCtx.fillStyle = sp.color;
    eCtx.shadowColor = sp.color;
    eCtx.shadowBlur = 8;
    eCtx.beginPath();
    eCtx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
    eCtx.fill();
    eCtx.globalAlpha = 1;
  }
  eCtx.shadowBlur = 0;

  if (document.getElementById('game-screen').classList.contains('active')) {
    drawGame(dt);
  }

  requestAnimationFrame(mainLoop);
}

window.onload = () => {
  applySettingsToUI();
  const centerX = window.innerWidth / 2;
  const centerY = Math.min(window.innerHeight * 0.42, 360);
  ['#f5c451', '#ec4899', '#14e3c5', '#a855f7', '#ffffff'].forEach((color, index) => {
    spawnUIEmbers(centerX + (index - 2) * 48, centerY, color, 28);
  });
  requestAnimationFrame(mainLoop);
};