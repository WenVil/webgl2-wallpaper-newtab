// Lightweight bilingual i18n (English & Chinese) for Swimming Kirby NewTab

const STRINGS = {
  en: {
    pageTitle: 'Swimming Kirby Live Wallpaper New Tab',
    searchModeTag: 'Bookmarks',
    searchPlaceholder: 'Search the web · Type /keyword to filter bookmarks',
    expandBtn: 'Bookmarks ▾',
    collapseBtn: 'Collapse ▴',
    stageHint: 'Tip: Long-press and drag any bookmark to pin on the water · Move or click water for live ripples',
    pinRemoveZone: 'Release to remove shortcut from wallpaper',
    ctxPinBtn: 'Pin to wallpaper',
    ctxUnpinBtn: 'Unpin from wallpaper',
    ctxNewTabBtn: 'Open in new tab',
    settingsBtn: '⚙ Settings',
    drawerTitle: 'Kirby Wallpaper & Bookmark Settings',
    closeAria: 'Close',
    groupBookmarks: 'Bookmarks & Interface',
    languageLabel: 'Language',
    langAuto: 'Auto (Browser)',
    langEn: 'English',
    langZh: '简体中文',
    bookmarkStyle: 'Bookmark Style',
    styleSquare: 'Square Tiles',
    styleChip: 'Compact Chips',
    iconSize: 'Icon Size',
    boardOpacity: 'Card Opacity',
    expandBlur: 'Expand Background Blur',
    searchEngine: 'Search Engine',
    engineBaidu: 'Baidu',
    groupKirby: 'Kirby & Interactive Effects',
    cursorRipple: 'Interactive Water Ripples',
    kirbyBlinking: 'Kirby Natural Blinking',
    musicNote: 'Floating Notes / Sleep zzZ',
    noteHide: 'Hidden (Default)',
    noteNotes: 'Floating Music Notes',
    noteSleep: 'Sleeping zzZ',
    groupLagoon: 'Lagoon Ecosystem & Lighting',
    waterCaustics: 'Underwater Caustics',
    causticsGranularity: 'Caustics Density',
    blippers: 'Swimming Blippers',
    fish: 'Underwater Fish Schools',
    cloudShadows: 'Drifting Cloud Shadows',
    lightShaft: 'Corner Sunbeams',
    dustMotes: 'Aqua Light Dust',
    groupPerfClock: 'Performance & Original Clock',
    parallax: 'Subtle Mouse Parallax',
    renderScale: 'Render Resolution',
    scalePerf: 'Performance (1.0x)',
    scaleBalanced: 'Balanced (1.25x Rec.)',
    scaleNative: 'Native Display',
    wallpaperFps: 'Wallpaper FPS (UI stays 144Hz)',
    fps60: '60 / 72 FPS (Recommended)',
    fps144: '144 Hz (Native)',
    fps30: '30 FPS (Power Saver)',
    gpuPreference: 'WebGL GPU Preference',
    gpuDefault: 'Browser Default',
    gpuHigh: 'High Performance (dGPU)',
    gpuLow: 'Power Saving (iGPU)',
    gpuCurrentPrefix: 'Active Renderer: ',
    gpuDetecting: 'Detecting...',
    gpuReloadPrompt: 'Saved — reload to apply',
    gpuReloadBtn: 'Reload Now',
    gpuTip: 'Note: On Windows, Edge GPU assignment is primarily controlled by Windows Settings → Display → Graphics; this acts as a WebGL preference hint.',
    showClock: 'Show Original Date & Clock',
    clock24h: '24-Hour Clock',
    clockSeconds: 'Show Seconds',
    footerShortcuts: '/ Search Bookmarks · B Toggle · Esc Close',
    resetBtn: 'Reset Defaults',
    // Dynamic JS strings
    defaultFolder: 'Bookmarks',
    tileTip: '{title}\n{url}\n(Long-press & drag to pin on wallpaper)',
    pinTip: '{title} · Long-press to move, right-click to unpin',
    searchMatchTitle: 'Matches for "{q}"',
    searchPromptTitle: 'Quick Bookmark Filter (type to search)',
    searchCountMeta: '{n} items · Enter opens first match',
    searchEmpty: 'No matching bookmarks found. Press Enter to search the web.',
    initFailed: 'WebGL2 initialization failed: {msg}',
  },
  zh: {
    pageTitle: 'Swimming Kirby 收藏夹新标签页',
    searchModeTag: '书签',
    searchPlaceholder: '搜索网页 · 输入 /关键词 搜索收藏夹',
    expandBtn: '展开收藏夹 ▾',
    collapseBtn: '收起收藏夹 ▴',
    stageHint: '提示：长按任意书签拖动，即可自由固定到水面任意位置 · 鼠标划过水面可触发实时涟漪',
    pinRemoveZone: '松手即可从壁纸移除该快捷方式',
    ctxPinBtn: '固定到壁纸桌面',
    ctxUnpinBtn: '从壁纸移除固定',
    ctxNewTabBtn: '在新标签页打开',
    settingsBtn: '⚙ 设置',
    drawerTitle: '卡比壁纸与收藏夹设置',
    closeAria: '关闭',
    groupBookmarks: '收藏夹与界面',
    languageLabel: '界面语言 (Language)',
    langAuto: '跟随浏览器 (Auto)',
    langEn: 'English',
    langZh: '简体中文',
    bookmarkStyle: '书签样式',
    styleSquare: '方块大图标',
    styleChip: '紧凑条形卡片',
    iconSize: '图标大小',
    boardOpacity: '分组底板透明度',
    expandBlur: '展开时背景模糊',
    searchEngine: '搜索引擎',
    engineBaidu: '百度',
    groupKirby: '卡比与互动特效',
    cursorRipple: '鼠标水面涟漪互动',
    kirbyBlinking: '卡比自然眨眼',
    musicNote: '头顶音符 / 睡觉 zzZ',
    noteHide: '隐藏 (原版默认)',
    noteNotes: '漂浮音符',
    noteSleep: '睡觉 zzZ',
    groupLagoon: '水域生态与光影',
    waterCaustics: '水下焦散光斑 (Caustics)',
    causticsGranularity: '焦散光纹密度',
    blippers: '泳镜小鱼 (Blippers)',
    fish: '水底游鱼群',
    cloudShadows: '云朵投影飘动',
    lightShaft: '右上角阳光光束',
    dustMotes: '水光尘埃光斑',
    groupPerfClock: '性能与原版时钟',
    parallax: '鼠标轻微视差',
    renderScale: '壁纸渲染精度',
    scalePerf: '极速流畅 (1.0x)',
    scaleBalanced: '高帧均衡 (1.25x 推荐)',
    scaleNative: '显示器原生',
    wallpaperFps: '壁纸渲染帧率 (界面始终 144Hz)',
    fps60: '60 / 72 FPS (均衡推荐)',
    fps144: '144 Hz (原生满帧)',
    fps30: '30 FPS (极省电)',
    gpuPreference: 'WebGL 显卡偏好',
    gpuDefault: '跟随浏览器默认',
    gpuHigh: '高性能显卡 (dGPU 优先)',
    gpuLow: '省电核显 (iGPU 优先)',
    gpuCurrentPrefix: '当前渲染器：',
    gpuDetecting: '检测中...',
    gpuReloadPrompt: '显卡偏好已保存，需刷新生效',
    gpuReloadBtn: '立即刷新',
    gpuTip: '注：Windows 下 Edge 的核显/独显分配主要由系统「设置 → 显示 → 显示卡」中的 Edge 策略决定，插件内选项仅作 WebGL 偏好提示。',
    showClock: '显示原版日期时钟',
    clock24h: '24 小时制',
    clockSeconds: '显示秒数',
    footerShortcuts: '/ 搜索书签 · B 展开收藏夹 · Esc 收起',
    resetBtn: '恢复默认',
    defaultFolder: '收藏夹',
    tileTip: '{title}\n{url}\n(长按可拖到壁纸固定)',
    pinTip: '{title} · 长按拖动位置，右键可移除',
    searchMatchTitle: '收藏夹匹配 "{q}"',
    searchPromptTitle: '收藏夹快速筛选 (继续输入关键词)',
    searchCountMeta: '{n} 项 · 回车打开首个结果',
    searchEmpty: '未找到匹配的收藏夹书签，按 Enter 直接使用网页搜索。',
    initFailed: '渲染初始化失败: {msg}',
  },
};

export function resolveLang(pref = 'auto') {
  try {
    const q = new URLSearchParams(window.location.search).get('lang');
    if (q === 'en' || q === 'zh') return q;
  } catch {
    // ignore
  }
  if (pref === 'en' || pref === 'zh') return pref;
  const nav = (navigator.language || 'en').toLowerCase();
  return nav.startsWith('zh') ? 'zh' : 'en';
}

export function t(lang, key, vars) {
  const dict = STRINGS[lang] || STRINGS.en;
  let s = dict[key] ?? STRINGS.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      s = s.replaceAll(`{${k}}`, String(v));
    }
  }
  return s;
}

export function applyTranslations(lang) {
  const dict = STRINGS[lang] || STRINGS.en;
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = dict.pageTitle;

  for (const el of document.querySelectorAll('[data-i18n]')) {
    const k = el.getAttribute('data-i18n');
    if (k && dict[k] !== undefined) el.textContent = dict[k];
  }
  for (const el of document.querySelectorAll('[data-i18n-placeholder]')) {
    const k = el.getAttribute('data-i18n-placeholder');
    if (k && dict[k] !== undefined) el.setAttribute('placeholder', dict[k]);
  }
  for (const el of document.querySelectorAll('[data-i18n-aria]')) {
    const k = el.getAttribute('data-i18n-aria');
    if (k && dict[k] !== undefined) el.setAttribute('aria-label', dict[k]);
  }
}
