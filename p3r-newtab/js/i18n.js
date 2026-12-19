// Lightweight bilingual i18n (English & Chinese) for P3R NewTab

const STRINGS = {
  en: {
    pageTitle: 'P3R Live Wallpaper New Tab',
    searchModeTag: 'Bookmarks',
    searchPlaceholder: 'Search the web · Type /keyword to filter bookmarks',
    expandBtn: 'Bookmarks ▾',
    collapseBtn: 'Collapse ▴',
    stageHint: 'Tip: Long-press and drag any bookmark to pin it anywhere on the wallpaper',
    pinRemoveZone: 'Release to remove shortcut from wallpaper',
    ctxPinBtn: 'Pin to wallpaper',
    ctxUnpinBtn: 'Unpin from wallpaper',
    ctxNewTabBtn: 'Open in new tab',
    settingsBtn: '⚙ Settings',
    drawerTitle: 'Wallpaper & Bookmark Settings',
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
    groupTimeChar: 'Time of Day & Characters',
    timeOfDay: 'Time of Day',
    todCycle: 'Auto Cycle (05/17/20h)',
    todDay: 'Day',
    todSunset: 'Sunset',
    todNight: 'Night',
    character: 'Passengers',
    charBoth: 'Makoto & Aigis',
    charProtag: 'Makoto Only (+Bag)',
    charAigis: 'Aigis Only (+Bag)',
    musicNotes: 'Headphone Notes / Sleep',
    notesOn: 'Floating Notes (Default)',
    notesSleep: 'Sleeping Zzz',
    notesHide: 'Hidden',
    groupWeather: 'Weather & Atmosphere',
    weather: 'Weather Mode',
    weatherNormal: 'Clear (Normal)',
    weatherRain: 'Heavy Rain + Streaks',
    weatherSnow: 'Snow + Fog',
    sakuraDaySunset: 'Cherry Blossoms (Day/Sunset)',
    sakuraNight: 'Cherry Blossoms (Night)',
    birdsDaySunset: 'Window Birds (Day/Sunset)',
    birdsNight: 'Window Birds (Night)',
    dustMotes: 'Ambient Dust Motes',
    bokehParticles: 'Bokeh Light Orbs',
    groupTrain: 'Train Motion & Performance',
    trainMoving: 'Train Rail Scrolling',
    railingSpeed: 'Railing Speed',
    trainShake: 'Cabin Shake & Straps',
    parallax: 'Mouse Parallax',
    bokehBlur: 'Window Depth Blur',
    renderScale: 'Render Resolution',
    scalePerf: 'Performance (1.0x)',
    scaleBalanced: 'Balanced (1.25x Rec.)',
    scaleNative: 'Native Display',
    wallpaperFps: 'Wallpaper FPS (UI stays 144Hz)',
    fps60: '60 / 72 FPS (Low Latency)',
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
    groupClock: 'Original P3R Clock & Logo',
    clockType: 'Clock Style',
    clockType1: 'Corner Triangle (Type 1)',
    clockType2: 'Top Center Anurati (Type 2)',
    clockHide: 'Hidden',
    clock24h: '24-Hour Clock',
    clockSeconds: 'Show Seconds',
    showP3Logo: 'Show P3R Corner Logo',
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
    pageTitle: 'P3R 收藏夹新标签页',
    searchModeTag: '书签',
    searchPlaceholder: '搜索网页 · 输入 /关键词 搜索收藏夹',
    expandBtn: '展开收藏夹 ▾',
    collapseBtn: '收起收藏夹 ▴',
    stageHint: '提示：长按任意书签拖动，即可自由固定到壁纸任意位置',
    pinRemoveZone: '松手即可从壁纸移除该快捷方式',
    ctxPinBtn: '固定到壁纸桌面',
    ctxUnpinBtn: '从壁纸移除固定',
    ctxNewTabBtn: '在新标签页打开',
    settingsBtn: '⚙ 设置',
    drawerTitle: '壁纸与收藏夹设置',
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
    groupTimeChar: '昼夜与角色',
    timeOfDay: '昼夜时段',
    todCycle: '自动循环 (05/17/20时)',
    todDay: '白天 (Day)',
    todSunset: '黄昏 (Sunset)',
    todNight: '夜晚 (Night)',
    character: '车厢角色',
    charBoth: '理 & 埃癸斯',
    charProtag: '仅结城理 (+书包)',
    charAigis: '仅埃癸斯 (+书包)',
    musicNotes: '耳机音符 / 睡觉特效',
    notesOn: '漂浮音符 (原版默认)',
    notesSleep: '睡觉 Zzz',
    notesHide: '隐藏',
    groupWeather: '天气与氛围粒子',
    weather: '天气模式',
    weatherNormal: '晴朗 (Normal)',
    weatherRain: '暴雨 + 车窗雨痕',
    weatherSnow: '暴雪 + 雾气',
    sakuraDaySunset: '樱花飘落 (白昼/黄昏)',
    sakuraNight: '樱花飘落 (夜晚)',
    birdsDaySunset: '窗外飞鸟 (白昼/黄昏)',
    birdsNight: '窗外飞鸟 (夜晚)',
    dustMotes: '空气光斑尘埃',
    bokehParticles: '梦幻光圈 Bokeh',
    groupTrain: '列车动态与性能',
    trainMoving: '列车行驶滚动',
    railingSpeed: '窗外铁轨速度',
    trainShake: '车身微震与吊环摆动',
    parallax: '鼠标视差响应',
    bokehBlur: '窗外景深虚化',
    renderScale: '壁纸渲染精度',
    scalePerf: '极速流畅 (1.0x)',
    scaleBalanced: '高帧均衡 (1.25x 推荐)',
    scaleNative: '显示器原生',
    wallpaperFps: '壁纸渲染帧率 (界面始终 144Hz)',
    fps60: '60 / 72 FPS (零输入延迟推荐)',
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
    groupClock: '原版 P3R 时钟与徽标',
    clockType: '时钟样式',
    clockType1: '右上角原版倒三角 (Type 1)',
    clockType2: '顶部居中 Anurati (Type 2)',
    clockHide: '隐藏时钟',
    clock24h: '24 小时制',
    clockSeconds: '显示秒数',
    showP3Logo: '显示 P3R 原版 Logo',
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
