// Xiaoshu bookmark flow + expandable center search + Samsung-style DIY wallpaper pins
import { t } from './i18n.js';

const DEMO_TREE_ZH = [
  {
    id: '0',
    title: '',
    children: [
      {
        id: '1',
        title: '书签栏',
        children: [
          { id: '101', title: 'GitHub', url: 'https://github.com/' },
          { id: '102', title: '哔哩哔哩', url: 'https://www.bilibili.com/' },
          { id: '103', title: '知乎', url: 'https://www.zhihu.com/' },
          { id: '104', title: 'Google 翻译', url: 'https://translate.google.com/' },
          { id: '105', title: 'ChatGPT', url: 'https://chatgpt.com/' },
          { id: '106', title: 'YouTube', url: 'https://www.youtube.com/' },
          {
            id: '11',
            title: '开发与文档',
            children: [
              { id: '111', title: 'MDN Web Docs', url: 'https://developer.mozilla.org/' },
              { id: '112', title: 'Can I Use', url: 'https://caniuse.com/' },
              { id: '113', title: 'Stack Overflow', url: 'https://stackoverflow.com/' },
              { id: '114', title: 'TypeScript', url: 'https://www.typescriptlang.org/' },
            ],
          },
          {
            id: '12',
            title: '影音与游戏',
            children: [
              { id: '121', title: 'Steam', url: 'https://store.steampowered.com/' },
              { id: '122', title: '网易云音乐', url: 'https://music.163.com/' },
              { id: '123', title: 'Kirby 官网', url: 'https://kirby.nintendo.com/' },
              { id: '124', title: 'Bangumi 番组计划', url: 'https://bgm.tv/' },
            ],
          },
        ],
      },
    ],
  },
];

const DEMO_TREE_EN = [
  {
    id: '0',
    title: '',
    children: [
      {
        id: '1',
        title: 'Bookmarks Bar',
        children: [
          { id: '101', title: 'GitHub', url: 'https://github.com/' },
          { id: '102', title: 'YouTube', url: 'https://www.youtube.com/' },
          { id: '103', title: 'Reddit', url: 'https://www.reddit.com/' },
          { id: '104', title: 'Translate', url: 'https://translate.google.com/' },
          { id: '105', title: 'ChatGPT', url: 'https://chatgpt.com/' },
          { id: '106', title: 'Hacker News', url: 'https://news.ycombinator.com/' },
          {
            id: '11',
            title: 'Dev & Docs',
            children: [
              { id: '111', title: 'MDN Web Docs', url: 'https://developer.mozilla.org/' },
              { id: '112', title: 'Can I Use', url: 'https://caniuse.com/' },
              { id: '113', title: 'Stack Overflow', url: 'https://stackoverflow.com/' },
              { id: '114', title: 'TypeScript', url: 'https://www.typescriptlang.org/' },
            ],
          },
          {
            id: '12',
            title: 'Media & Gaming',
            children: [
              { id: '121', title: 'Steam', url: 'https://store.steampowered.com/' },
              { id: '122', title: 'Spotify', url: 'https://open.spotify.com/' },
              { id: '123', title: 'Kirby Official', url: 'https://kirby.nintendo.com/' },
              { id: '124', title: 'MyAnimeList', url: 'https://myanimelist.net/' },
            ],
          },
        ],
      },
    ],
  },
];

const SEARCH_ENGINES = {
  bing: 'https://www.bing.com/search?q=',
  google: 'https://www.google.com/search?q=',
  baidu: 'https://www.baidu.com/s?wd=',
};

const PINS_STORAGE_KEY = 'kirby_diy_wallpaper_pins_v1';
const COLLAPSE_STORAGE_KEY = 'kirby_collapsed_folders_v1';
const LONG_PRESS_MS = 300;
const MOVE_CANCEL_PX = 8;

function hasExtensionBookmarks() {
  return typeof chrome !== 'undefined' && chrome.bookmarks && typeof chrome.bookmarks.getTree === 'function';
}

function getFaviconUrl(pageUrl) {
  if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
    try {
      const u = new URL(chrome.runtime.getURL('/_favicon/'));
      u.searchParams.set('pageUrl', pageUrl);
      u.searchParams.set('size', '64');
      return u.toString();
    } catch {
      return '';
    }
  }
  return '';
}

function extractDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function firstChar(title, url) {
  const s = (title || extractDomain(url) || '?').trim();
  return s.charAt(0).toUpperCase();
}

async function loadPins() {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    return new Promise((resolve) => {
      chrome.storage.local.get(PINS_STORAGE_KEY, (res) => {
        resolve(Array.isArray(res?.[PINS_STORAGE_KEY]) ? res[PINS_STORAGE_KEY] : []);
      });
    });
  }
  try {
    const raw = localStorage.getItem(PINS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePins(pins) {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.set({ [PINS_STORAGE_KEY]: pins });
  }
  try {
    localStorage.setItem(PINS_STORAGE_KEY, JSON.stringify(pins));
  } catch {
    // ignore quota errors
  }
}

function loadCollapsedSet() {
  try {
    const raw = localStorage.getItem(COLLAPSE_STORAGE_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function saveCollapsedSet(set) {
  try {
    localStorage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // ignore
  }
}

function collectFlows(roots, defaultFolder = 'Bookmarks') {
  const flows = [];
  const allItems = [];

  function walk(node, pathParts, depth) {
    if (!node) return;
    if (node.url) {
      allItems.push({
        id: node.id,
        title: node.title || extractDomain(node.url) || node.url,
        url: node.url,
        folderPath: pathParts.join(' / '),
      });
      return;
    }

    const children = node.children || [];
    const directLinks = children.filter((c) => Boolean(c.url));
    const subFolders = children.filter((c) => !c.url);
    const label = node.title || defaultFolder;
    const isRoot = node.id === '0';
    const nextPath = isRoot ? [] : (depth === 1 ? [] : [...pathParts, label]);

    if (!isRoot && directLinks.length > 0) {
      const displayTitle = depth === 1 ? label : [...pathParts, label].join(' / ');
      const items = directLinks.map((c) => ({
        id: c.id,
        title: c.title || extractDomain(c.url) || c.url,
        url: c.url,
        folderPath: displayTitle,
      }));
      flows.push({
        id: node.id,
        title: displayTitle,
        items,
      });
      for (const it of items) allItems.push(it);
    }

    for (const sf of subFolders) {
      walk(sf, nextPath, depth + 1);
    }
  }

  for (const r of roots) walk(r, [], 0);
  return { flows, allItems };
}

function createIconNode(title, url, boxClass, fallbackClass) {
  const box = document.createElement('div');
  box.className = boxClass;

  const fallback = document.createElement('span');
  fallback.className = fallbackClass;
  fallback.textContent = firstChar(title, url);

  const favUrl = getFaviconUrl(url);
  if (favUrl) {
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.draggable = false;
    img.src = favUrl;
    img.addEventListener('error', () => {
      img.remove();
      fallback.style.display = 'flex';
    });
    fallback.style.display = 'none';
    box.appendChild(img);
  }
  box.appendChild(fallback);
  return box;
}

export class BookmarkController {
  constructor(els, getSettings, onOpenStateChange, getLang = () => 'en') {
    this.els = els;
    this.getSettings = getSettings;
    this.onOpenStateChange = onOpenStateChange;
    this.getLang = getLang;
    this.flows = [];
    this.allItems = [];
    this.pins = [];
    this.isOpen = false;
    this.openedBySlash = false;
    this.inSearchMode = false;
    this.searchQuery = '';
    this.searchTimer = 0;
    this.collapsedIds = loadCollapsedSet();
    this.isLiveExtension = hasExtensionBookmarks();

    // Long-press DIY drag state
    this.holdTimer = 0;
    this.pendingHold = null;
    this.dragState = null;
    this.suppressClickUntil = 0;
    this.ctxTarget = null;
  }

  async init() {
    this.pins = await loadPins();
    this.bindEvents();
    await this.reload();
    this.renderPins();
    this.syncOpenUi();

    if (this.isLiveExtension) {
      const refresh = () => this.reload();
      chrome.bookmarks.onCreated.addListener(refresh);
      chrome.bookmarks.onRemoved.addListener(refresh);
      chrome.bookmarks.onChanged.addListener(refresh);
      chrome.bookmarks.onMoved.addListener(refresh);
    }
  }

  setOpen(open) {
    if (this.isOpen === open) return;
    this.isOpen = open;
    if (!open) this.openedBySlash = false;
    this.syncOpenUi();
    if (this.onOpenStateChange) {
      this.onOpenStateChange(open && !this.dragState);
    }
  }

  syncOpenUi() {
    const { root, expandBtn, scrim, modeTag } = this.els;
    root.classList.toggle('is-open', this.isOpen);
    root.classList.toggle('is-dragging-pin', Boolean(this.dragState));
    if (scrim) scrim.classList.toggle('is-open', this.isOpen && !this.dragState);
    if (modeTag) modeTag.hidden = !this.inSearchMode;
    if (expandBtn) {
      const lang = this.getLang();
      expandBtn.textContent = this.isOpen ? t(lang, 'collapseBtn') : t(lang, 'expandBtn');
    }
  }

  bindEvents() {
    const { scrim, searchInput, searchForm, expandBtn, collapseBtn, stage, flowList, ctxMenu, ctxPinBtn, ctxUnpinBtn, ctxNewTabBtn } = this.els;

    expandBtn.addEventListener('click', () => {
      this.openedBySlash = false;
      this.setOpen(!this.isOpen);
    });

    if (collapseBtn) {
      collapseBtn.addEventListener('click', () => this.setOpen(false));
    }

    if (scrim) {
      scrim.addEventListener('click', () => {
        if (performance.now() < this.suppressClickUntil || this.dragState) return;
        this.setOpen(false);
      });
    }

    if (stage) {
      stage.addEventListener('click', (e) => {
        if (performance.now() < this.suppressClickUntil || this.dragState) return;
        if (e.target === stage || e.target === flowList) {
          this.setOpen(false);
        }
      });
    }

    searchInput.addEventListener('input', () => {
      const raw = searchInput.value;
      const isCmd = raw.startsWith('/');
      const nextQuery = isCmd ? raw.slice(1).trim().toLowerCase() : '';

      if (isCmd) {
        if (!this.isOpen) {
          this.openedBySlash = true;
          this.setOpen(true);
        }
      } else if (this.openedBySlash) {
        this.openedBySlash = false;
        this.setOpen(false);
      }

      if (isCmd !== this.inSearchMode || nextQuery !== this.searchQuery) {
        this.inSearchMode = isCmd;
        this.searchQuery = nextQuery;
        this.syncOpenUi();
        clearTimeout(this.searchTimer);
        this.searchTimer = setTimeout(() => {
          this.renderBoard();
        }, 60);
      }
    });

    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      let raw = searchInput.value.trim();
      if (!raw) return;
      if (raw.startsWith('/')) {
        const q = raw.slice(1).trim().toLowerCase();
        if (!q) return;
        const hit = this.allItems.find(
          (it) => it.title.toLowerCase().includes(q) || it.url.toLowerCase().includes(q)
        );
        if (hit) {
          window.location.href = hit.url;
          return;
        }
        raw = raw.slice(1).trim();
        if (!raw) return;
      }
      if (/^https?:\/\//i.test(raw)) {
        window.location.href = raw;
        return;
      }
      if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(raw)) {
        window.location.href = `https://${raw}`;
        return;
      }
      const base = SEARCH_ENGINES[this.getSettings().searchEngine] || SEARCH_ENGINES.bing;
      window.location.href = base + encodeURIComponent(raw);
    });

    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      } else if (!typing && e.key === '/') {
        e.preventDefault();
        searchInput.focus();
        if (!searchInput.value) {
          searchInput.value = '/';
          searchInput.dispatchEvent(new Event('input'));
        } else {
          searchInput.select();
        }
      } else if (!typing && (e.key.toLowerCase() === 'b' || e.key.toLowerCase() === 'h')) {
        this.openedBySlash = false;
        this.setOpen(!this.isOpen);
      } else if (e.key === 'Escape') {
        const drawer = document.getElementById('settingsDrawer');
        if (drawer && drawer.classList.contains('is-open')) return;
        if (this.dragState) {
          this.cancelDrag();
          return;
        }
        if (this.inSearchMode || searchInput.value) {
          searchInput.value = '';
          searchInput.dispatchEvent(new Event('input'));
        } else if (this.isOpen) {
          this.setOpen(false);
        }
      }
    });

    // Suppress accidental link click right after long-press drag release
    document.addEventListener(
      'click',
      (e) => {
        if (performance.now() < this.suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (ctxMenu && !ctxMenu.hidden && !ctxMenu.contains(e.target)) {
          ctxMenu.hidden = true;
        }
      },
      true
    );

    // Context menu actions
    ctxPinBtn.addEventListener('click', () => {
      if (!this.ctxTarget) return;
      const col = this.pins.length % 5;
      const row = Math.floor(this.pins.length / 5) % 3;
      this.pinItemAt(this.ctxTarget, 14 + col * 11, 66 + row * 12);
      ctxMenu.hidden = true;
    });

    ctxUnpinBtn.addEventListener('click', () => {
      if (!this.ctxTarget?.pinKey) return;
      this.removePinByKey(this.ctxTarget.pinKey);
      ctxMenu.hidden = true;
    });

    ctxNewTabBtn.addEventListener('click', () => {
      if (this.ctxTarget?.url) {
        window.open(this.ctxTarget.url, '_blank', 'noopener');
      }
      ctxMenu.hidden = true;
    });

    // Global pointer move / up for smooth 144Hz dragging
    window.addEventListener(
      'pointermove',
      (e) => {
        if (this.pendingHold && !this.dragState) {
          const dx = e.clientX - this.pendingHold.startX;
          const dy = e.clientY - this.pendingHold.startY;
          if (dx * dx + dy * dy > MOVE_CANCEL_PX * MOVE_CANCEL_PX) {
            clearTimeout(this.holdTimer);
            this.pendingHold = null;
          }
        }
        if (this.dragState) {
          this.dragState.x = e.clientX;
          this.dragState.y = e.clientY;
          this.updateDragGhost(e.clientX, e.clientY);
        }
      },
      { passive: true }
    );

    window.addEventListener('pointerup', (e) => {
      clearTimeout(this.holdTimer);
      this.pendingHold = null;
      if (this.dragState) {
        this.finishDrag(e.clientX, e.clientY);
      }
    });

    window.addEventListener('pointercancel', () => {
      clearTimeout(this.holdTimer);
      this.pendingHold = null;
      if (this.dragState) {
        this.cancelDrag();
      }
    });
  }

  attachLongPress(el, payload) {
    el.draggable = false;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      clearTimeout(this.holdTimer);
      this.pendingHold = {
        startX: e.clientX,
        startY: e.clientY,
        payload,
      };
      this.holdTimer = setTimeout(() => {
        if (!this.pendingHold) return;
        const cur = this.pendingHold;
        this.pendingHold = null;
        this.startDrag(cur.payload, cur.startX, cur.startY);
      }, LONG_PRESS_MS);
    });

    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.openContextMenu(e.clientX, e.clientY, payload);
    });
  }

  openContextMenu(x, y, payload) {
    const { ctxMenu, ctxPinBtn, ctxUnpinBtn } = this.els;
    this.ctxTarget = payload;
    ctxPinBtn.hidden = Boolean(payload.pinKey);
    ctxUnpinBtn.hidden = !payload.pinKey;
    ctxMenu.hidden = false;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    ctxMenu.style.left = `${Math.min(x, vw - 170)}px`;
    ctxMenu.style.top = `${Math.min(y, vh - 120)}px`;
  }

  startDrag(payload, x, y) {
    const { dragGhost, removeZone } = this.els;
    this.dragState = {
      ...payload,
      x,
      y,
      wasPinned: Boolean(payload.pinKey),
    };

    dragGhost.replaceChildren();
    dragGhost.appendChild(createIconNode(payload.title, payload.url, 'pin-box', 'pin-fallback'));
    const lbl = document.createElement('span');
    lbl.className = 'pin-title';
    lbl.textContent = payload.title;
    dragGhost.appendChild(lbl);
    dragGhost.hidden = false;

    if (this.dragState.wasPinned) {
      removeZone.hidden = false;
    }

    document.body.classList.add('is-pin-dragging');
    this.syncOpenUi();
    // Temporarily reveal sharp wallpaper underneath so user aims cleanly on the train scene
    if (this.onOpenStateChange) this.onOpenStateChange(false);
    this.updateDragGhost(x, y);
  }

  updateDragGhost(x, y) {
    const { dragGhost, removeZone } = this.els;
    dragGhost.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(1.08)`;

    if (this.dragState?.wasPinned && !removeZone.hidden) {
      const r = removeZone.getBoundingClientRect();
      const over = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      removeZone.classList.toggle('is-hover', over);
    }
  }

  finishDrag(x, y) {
    const st = this.dragState;
    const { dragGhost, removeZone } = this.els;
    let droppedOnRemove = false;
    if (st.wasPinned && !removeZone.hidden) {
      const r = removeZone.getBoundingClientRect();
      droppedOnRemove = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }

    dragGhost.hidden = true;
    removeZone.hidden = true;
    removeZone.classList.remove('is-hover');
    document.body.classList.remove('is-pin-dragging');
    this.dragState = null;
    this.suppressClickUntil = performance.now() + 280;

    if (droppedOnRemove && st.pinKey) {
      this.removePinByKey(st.pinKey);
    } else {
      const xPct = Math.max(4, Math.min(96, (x / Math.max(1, window.innerWidth)) * 100));
      const yPct = Math.max(7, Math.min(93, (y / Math.max(1, window.innerHeight)) * 100));
      if (st.pinKey) {
        const target = this.pins.find((p) => p.pinKey === st.pinKey);
        if (target) {
          target.xPct = xPct;
          target.yPct = yPct;
          savePins(this.pins);
          this.renderPins();
        }
      } else {
        this.pinItemAt(st, xPct, yPct);
      }
    }

    this.syncOpenUi();
    if (this.onOpenStateChange) this.onOpenStateChange(this.isOpen);
  }

  cancelDrag() {
    const { dragGhost, removeZone } = this.els;
    dragGhost.hidden = true;
    removeZone.hidden = true;
    removeZone.classList.remove('is-hover');
    document.body.classList.remove('is-pin-dragging');
    this.dragState = null;
    this.syncOpenUi();
    if (this.onOpenStateChange) this.onOpenStateChange(this.isOpen);
  }

  pinItemAt(item, xPct, yPct) {
    const existing = this.pins.find((p) => p.url === item.url);
    if (existing) {
      existing.xPct = xPct;
      existing.yPct = yPct;
    } else {
      this.pins.push({
        pinKey: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: item.title,
        url: item.url,
        xPct,
        yPct,
      });
    }
    savePins(this.pins);
    this.renderPins();
  }

  removePinByKey(pinKey) {
    this.pins = this.pins.filter((p) => p.pinKey !== pinKey);
    savePins(this.pins);
    this.renderPins();
  }

  async reload() {
    const lang = this.getLang();
    const demo = lang === 'zh' ? DEMO_TREE_ZH : DEMO_TREE_EN;
    const tree = this.isLiveExtension
      ? await new Promise((resolve) => chrome.bookmarks.getTree(resolve))
      : demo;
    const { flows, allItems } = collectFlows(tree, t(lang, 'defaultFolder'));
    this.flows = flows;
    this.allItems = allItems;
    this.renderBoard();
  }

  createBoardTile(item, styleMode) {
    const lang = this.getLang();
    const a = document.createElement('a');
    a.href = item.url;
    a.title = t(lang, 'tileTip', { title: item.title, url: item.url });

    if (styleMode === 'chip') {
      a.className = 'chip-item';
      const iconWrap = createIconNode(item.title, item.url, 'chip-icon', 'chip-fallback');
      const title = document.createElement('span');
      title.className = 'chip-title';
      title.textContent = item.title;
      a.append(iconWrap, title);
    } else {
      a.className = 'sq-item';
      const box = createIconNode(item.title, item.url, 'sq-box', 'sq-fallback');
      const title = document.createElement('div');
      title.className = 'sq-title';
      title.textContent = item.title;
      a.append(box, title);
    }

    this.attachLongPress(a, { id: item.id, title: item.title, url: item.url });
    return a;
  }

  renderPins() {
    const lang = this.getLang();
    const { pinLayer } = this.els;
    pinLayer.replaceChildren();
    for (const pin of this.pins) {
      const a = document.createElement('a');
      a.className = 'wallpaper-pin';
      a.href = pin.url;
      a.title = t(lang, 'pinTip', { title: pin.title });
      a.style.left = `${pin.xPct}%`;
      a.style.top = `${pin.yPct}%`;

      const box = createIconNode(pin.title, pin.url, 'pin-box', 'pin-fallback');
      const title = document.createElement('span');
      title.className = 'pin-title';
      title.textContent = pin.title;
      a.append(box, title);

      this.attachLongPress(a, pin);
      pinLayer.appendChild(a);
    }
  }

  renderBoard() {
    const settings = this.getSettings();
    const { root, flowList } = this.els;
    const tileStyle = settings.bookmarkStyle || 'square';
    root.dataset.tileStyle = tileStyle;

    flowList.replaceChildren();

    if (this.inSearchMode) {
      const matches = this.searchQuery
        ? this.allItems.filter(
            (it) =>
              it.title.toLowerCase().includes(this.searchQuery) ||
              it.url.toLowerCase().includes(this.searchQuery)
          )
        : this.allItems.slice(0, 36);
      const sec = document.createElement('section');
      sec.className = 'flow';

      const head = document.createElement('div');
      head.className = 'flow-header';
      const lang = this.getLang();
      const tEl = document.createElement('span');
      tEl.className = 'flow-title';
      tEl.textContent = this.searchQuery
        ? t(lang, 'searchMatchTitle', { q: this.searchQuery })
        : t(lang, 'searchPromptTitle');
      const m = document.createElement('span');
      m.className = 'flow-meta';
      m.textContent = t(lang, 'searchCountMeta', { n: matches.length });
      head.append(tEl, m);

      const body = document.createElement('div');
      body.className = `flow-grid flow-grid-${tileStyle}`;
      for (const item of matches.slice(0, 48)) {
        body.appendChild(this.createBoardTile(item, tileStyle));
      }
      if (matches.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'flow-empty';
        empty.textContent = t(lang, 'searchEmpty');
        body.appendChild(empty);
      }
      sec.append(head, body);
      flowList.appendChild(sec);
      return;
    }

    for (const flow of this.flows) {
      const collapsed = this.collapsedIds.has(flow.id);
      const sec = document.createElement('section');
      sec.className = `flow ${collapsed ? 'is-collapsed' : ''}`;

      const head = document.createElement('button');
      head.type = 'button';
      head.className = 'flow-header';
      const t = document.createElement('span');
      t.className = 'flow-title';
      t.textContent = flow.title;
      const m = document.createElement('span');
      m.className = 'flow-meta';
      m.textContent = `${flow.items.length} ${collapsed ? '▸' : '▾'}`;
      head.append(t, m);

      head.addEventListener('click', () => {
        if (this.collapsedIds.has(flow.id)) {
          this.collapsedIds.delete(flow.id);
        } else {
          this.collapsedIds.add(flow.id);
        }
        saveCollapsedSet(this.collapsedIds);
        this.renderBoard();
      });

      const body = document.createElement('div');
      body.className = `flow-grid flow-grid-${tileStyle}`;
      if (!collapsed) {
        for (const item of flow.items) {
          body.appendChild(this.createBoardTile(item, tileStyle));
        }
      }

      sec.append(head, body);
      flowList.appendChild(sec);
    }
  }
}
