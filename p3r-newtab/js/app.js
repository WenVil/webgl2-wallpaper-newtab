import { P3RSceneEngine } from './engine.js';
import { BookmarkController } from './bookmarks.js';
import { resolveLang, applyTranslations, t } from './i18n.js';

const STORAGE_KEY = 'p3r_newtab_settings_v5';

const DEFAULT_SETTINGS = {
  language: 'auto', // 'auto' | 'en' | 'zh'
  timeOfDay: 'cycle', // 'cycle' | 'day' | 'sunset' | 'night'
  character: 'both', // 'both' | 'protag' | 'aigis'
  musicNotes: 'notes', // 'notes' | 'sleep' | 'hide'
  weather: 'normal', // 'normal' | 'rain' | 'snow'
  sakuraDaySunset: false,
  sakuraNight: false,
  birdsDaySunset: true,
  birdsNight: false,
  dustMotes: 0.7,
  bokehParticles: true,
  trainMoving: true,
  railingSpeed: -1.15,
  trainShake: true,
  parallax: true,
  bokehBlur: 0,
  expandBlur: 0.65,
  renderScale: 'balanced', // 'performance' | 'balanced' | 'native'
  wallpaperFps: '60', // '60' | '144' | '30'
  gpuPreference: 'default', // 'default' | 'high-performance' | 'low-power'
  clockType: 'type1', // 'type1' | 'type2' | 'hide'
  clock24h: true,
  clockSeconds: true,
  showP3Logo: false,
  bookmarkStyle: 'square', // 'square' | 'chip'
  boardOpacity: 0.42,
  iconSize: 62,
  searchEngine: 'bing',
};

const DAYS_SPACED_ABBR = ['S U N', 'M O N', 'T U E', 'W E D', 'T H U', 'F R I', 'S A T'];
const DAYS_SPACED_FULL = [
  'S U N D A Y', 'M O N D A Y', 'T U E S D A Y', 'W E D N E S D A Y',
  'T H U R S D A Y', 'F R I D A Y', 'S A T U R D A Y',
];
const MONTHS_TITLE = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

async function loadStoredSettings() {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    return new Promise((resolve) => {
      chrome.storage.local.get(STORAGE_KEY, (res) => {
        resolve({ ...DEFAULT_SETTINGS, ...(res?.[STORAGE_KEY] || {}) });
      });
    });
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveStoredSettings(settings) {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.set({ [STORAGE_KEY]: settings });
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

function formatClock(now, use24h, showSec) {
  let h = now.getHours();
  if (!use24h) {
    h = h % 12 || 12;
  }
  const hh = String(h).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return showSec ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
}

function applyCssVars(settings) {
  const root = document.documentElement;
  root.style.setProperty('--bm-card-alpha', String(settings.boardOpacity));
  root.style.setProperty('--sq-size', `${settings.iconSize}px`);
}

function bindSettingsDrawer(settings, updateSettings) {
  const drawer = document.getElementById('settingsDrawer');
  const backdrop = document.getElementById('drawerBackdrop');
  const openBtn = document.getElementById('settingsBtn');
  const closeBtn = document.getElementById('closeSettingsBtn');
  const resetBtn = document.getElementById('resetSettingsBtn');

  const toggleDrawer = (open) => {
    drawer.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
  };

  openBtn.addEventListener('click', () => toggleDrawer(!drawer.classList.contains('is-open')));
  closeBtn.addEventListener('click', () => toggleDrawer(false));
  backdrop.addEventListener('click', () => toggleDrawer(false));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) {
      toggleDrawer(false);
    }
  });

  const controls = drawer.querySelectorAll('[data-setting]');
  const syncControls = () => {
    for (const el of controls) {
      const key = el.dataset.setting;
      if (el.type === 'checkbox') {
        el.checked = Boolean(settings[key]);
      } else {
        el.value = String(settings[key]);
      }
      const valBadge = drawer.querySelector(`[data-value-for="${key}"]`);
      if (valBadge) {
        valBadge.textContent = String(settings[key]);
      }
    }
  };

  for (const el of controls) {
    const evt = el.type === 'range' ? 'input' : 'change';
    el.addEventListener(evt, () => {
      const key = el.dataset.setting;
      let val;
      if (el.type === 'checkbox') {
        val = el.checked;
      } else if (el.type === 'range') {
        val = parseFloat(el.value);
      } else {
        val = el.value;
      }
      updateSettings({ [key]: val });
      const valBadge = drawer.querySelector(`[data-value-for="${key}"]`);
      if (valBadge) valBadge.textContent = String(val);
    });
  }

  resetBtn.addEventListener('click', () => {
    updateSettings({ ...DEFAULT_SETTINGS });
    syncControls();
  });

  syncControls();
}

function createClockUpdater(getSettings) {
  const hud = document.getElementById('p3ClockHud');
  const hud1 = document.getElementById('clockType1');
  const hud2 = document.getElementById('clockType2');
  const logoImg = document.getElementById('p3LogoCorner');
  const t1Date = document.getElementById('t1Date');
  const t1Day = document.getElementById('t1Day');
  const t1Time = document.getElementById('t1Time');
  const t2Time = document.getElementById('t2Time');
  const t2Day = document.getElementById('t2Day');
  const t2Date = document.getElementById('t2Date');

  const updateNow = () => {
    const s = getSettings();
    const now = new Date();

    hud.dataset.type = s.clockType;
    hud.classList.toggle('has-logo', Boolean(s.showP3Logo));
    hud.hidden = s.clockType === 'hide' && !s.showP3Logo;
    hud1.hidden = s.clockType !== 'type1';
    hud2.hidden = s.clockType !== 'type2';
    logoImg.hidden = !s.showP3Logo;

    const shell = document.getElementById('uiShell');
    if (shell) shell.dataset.clock = s.clockType;

    const dateStr = `${now.getMonth() + 1}/${now.getDate()}`;
    const timeStr = formatClock(now, s.clock24h, s.clockSeconds);

    if (s.clockType === 'type1') {
      t1Date.textContent = dateStr;
      t1Day.textContent = DAYS_SPACED_ABBR[now.getDay()];
      t1Time.textContent = timeStr;
    } else if (s.clockType === 'type2') {
      t2Day.textContent = DAYS_SPACED_FULL[now.getDay()];
      t2Date.textContent = `${now.getDate()} ${MONTHS_TITLE[now.getMonth()]} ${now.getFullYear()}`;
      t2Time.textContent = `-${formatClock(now, s.clock24h, s.clockSeconds)}-`;
    }
  };

  updateNow();
  setInterval(updateNow, 1000);
  return updateNow;
}

async function main() {
  const settings = await loadStoredSettings();
  let currentLang = resolveLang(settings.language);
  applyTranslations(currentLang);
  applyCssVars(settings);

  const canvas = document.getElementById('sceneCanvas');
  const loadingMask = document.getElementById('loadingMask');
  const initialGpuPref = settings.gpuPreference || 'default';
  const engine = new P3RSceneEngine(canvas, settings);

  let updateClock = () => {};
  let bmCtrl = null;

  const updateSettings = (patch) => {
    Object.assign(settings, patch);
    saveStoredSettings(settings);
    if ('language' in patch) {
      currentLang = resolveLang(settings.language);
      applyTranslations(currentLang);
      if (bmCtrl) {
        bmCtrl.reload();
        bmCtrl.renderPins();
        bmCtrl.syncOpenUi();
      }
      const gpuEl = document.getElementById('gpuRendererLabel');
      if (gpuEl) gpuEl.textContent = engine.getGpuInfo();
    }
    applyCssVars(settings);
    updateClock();
    if ('renderScale' in patch) engine.resize();
    if ('gpuPreference' in patch) {
      const note = document.getElementById('gpuReloadHint');
      if (note) note.hidden = (settings.gpuPreference || 'default') === initialGpuPref;
    }
    if (bmCtrl && ('bookmarkStyle' in patch || 'iconSize' in patch)) {
      bmCtrl.renderBoard();
    }
  };

  bmCtrl = new BookmarkController(
    {
      root: document.getElementById('uiShell'),
      scrim: document.getElementById('expandScrim'),
      stage: document.getElementById('bookmarkStage'),
      flowList: document.getElementById('flowContainer'),
      pinLayer: document.getElementById('wallpaperPinLayer'),
      dragGhost: document.getElementById('dragGhost'),
      removeZone: document.getElementById('pinRemoveZone'),
      searchForm: document.getElementById('searchForm'),
      searchInput: document.getElementById('searchInput'),
      modeTag: document.getElementById('searchModeTag'),
      expandBtn: document.getElementById('expandBtn'),
      collapseBtn: document.getElementById('collapseBtn'),
      ctxMenu: document.getElementById('pinContextMenu'),
      ctxPinBtn: document.getElementById('ctxPinBtn'),
      ctxUnpinBtn: document.getElementById('ctxUnpinBtn'),
      ctxNewTabBtn: document.getElementById('ctxNewTabBtn'),
    },
    () => settings,
    (isExpandedBlur) => {
      engine.setUiExpanded(isExpandedBlur);
      const hud = document.getElementById('p3ClockHud');
      if (hud) hud.classList.toggle('is-dimmed', Boolean(isExpandedBlur));
    },
    () => currentLang
  );

  await bmCtrl.init();
  updateClock = createClockUpdater(() => settings);
  bindSettingsDrawer(settings, updateSettings);
  const gpuEl = document.getElementById('gpuRendererLabel');
  if (gpuEl) gpuEl.textContent = engine.getGpuInfo();
  const reloadBtn = document.getElementById('gpuReloadBtn');
  if (reloadBtn) reloadBtn.addEventListener('click', () => window.location.reload());

  let winW = Math.max(1, window.innerWidth);
  let winH = Math.max(1, window.innerHeight);
  window.addEventListener('resize', () => {
    winW = Math.max(1, window.innerWidth);
    winH = Math.max(1, window.innerHeight);
    engine.resize();
  });
  window.addEventListener(
    'mousemove',
    (e) => {
      engine.setMouseNorm((e.clientX / winW) * 2 - 1, (e.clientY / winH) * 2 - 1);
    },
    { passive: true }
  );

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      engine.pause();
    } else {
      updateClock();
      engine.start();
    }
  });

  try {
    await engine.init(() => {
      loadingMask.classList.add('is-hidden');
    });
  } catch (err) {
    console.error(err);
    loadingMask.textContent = t(currentLang, 'initFailed', { msg: err.message });
  }
}

main();
