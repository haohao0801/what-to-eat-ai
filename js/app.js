import {
  CUISINE_BY_ID,
  CUISINE_CATALOG,
  DEFAULT_VIEW_CENTER,
  DISTANCE_PRESETS,
  EMPTY_FILTERS,
  GEMINI_MODELS,
  GEMINI_SYSTEM_PROMPT,
  PRICE_LEVELS,
  QUICK_PROMPTS,
  STORAGE_KEYS,
} from './constants.js';
import { filterAndScoreRestaurants } from './filterEngine.js';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
  estimateWalkMinutes,
  formatCoordinates,
  formatDistance,
  haversineDistance,
  requestBrowserLocation,
} from './location.js';
import { RestaurantMap } from './map.js';
import { fetchNearbyOsmRestaurants, parseOpeningHours } from './overpass.js';
import { parseUserQuery } from './parser.js';
import { generateDemoRestaurants } from './sampleData.js';

const state = {
  location: { lat: DEFAULT_VIEW_CENTER.lat, lng: DEFAULT_VIEW_CENTER.lng },
  locationStatus: 'default', // 'default' | 'gps' | 'manual'
  locationLabel: DEFAULT_VIEW_CENTER.label,
  dataSource: loadStorage(STORAGE_KEYS.dataSource, 'osm'), // 'osm' | 'demo'
  strictMode: loadStorage(STORAGE_KEYS.strictFilter, 'false') === 'true',
  apiKey: loadStorage(STORAGE_KEYS.geminiApiKey, ''),
  geminiModel: loadStorage(STORAGE_KEYS.geminiModel, GEMINI_MODELS[0].id),

  filters: { ...EMPTY_FILTERS },
  lastParseResult: null,
  inspectorTab: 'json',

  rawRestaurants: [],
  filteredRestaurants: [],
  showAllResults: false,
  selectedRestaurantId: null,
  loading: false,
  error: null,
  lastFetchInfo: null,
  pickMode: false,
  mobileView: 'list',
  spinTimer: null,
  currentPicked: null,
};

const els = {};
let mapCtrl = null;

function loadStorage(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key, val) {
  try {
    if (val === null || val === undefined || val === '') localStorage.removeItem(key);
    else localStorage.setItem(key, String(val));
  } catch {
    // ignore storage errors
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  els.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 2800);
}

function bindElements() {
  const ids = [
    'btnSourceOsm',
    'btnSourceDemo',
    'btnOpenSettings',
    'aiStatusDot',
    'aiStatusLabel',
    'locationTitle',
    'locationMeta',
    'btnLocate',
    'btnPickOnMap',
    'promptForm',
    'promptInput',
    'btnParse',
    'btnParseText',
    'quickPrompts',
    'aiWarningBanner',
    'aiSummaryBar',
    'parseModeBadge',
    'aiSummaryText',
    'btnToggleJson',
    'inspectorPanel',
    'inspectorModelLabel',
    'inspectorCode',
    'btnCopyJson',
    'activeChips',
    'btnToggleManual',
    'btnResetFilters',
    'btnRandomPick',
    'manualFiltersPanel',
    'filterDistance',
    'filterPriceLevel',
    'filterMaxBudget',
    'filterMinRating',
    'filterDiningMode',
    'filterOpenNow',
    'filterVegetarian',
    'manualCuisinePills',
    'filterIncludeKw',
    'filterExcludeKw',
    'filterStrictMode',
    'dataNotice',
    'btnTabList',
    'btnTabMap',
    'mobileResultCount',
    'workspace',
    'resultCount',
    'dataSourcePill',
    'btnRefreshData',
    'listLoading',
    'listError',
    'restaurantList',
    'mapPickBanner',
    'btnCancelPick',
    'settingsModal',
    'inputApiKey',
    'selectGeminiModel',
    'settingsStatusText',
    'btnClearApiKey',
    'btnSaveSettings',
    'pickerModal',
    'pickerSub',
    'pickerSlot',
    'pickerSlotName',
    'pickerSlotMeta',
    'pickerResultExtra',
    'btnSpinAgain',
    'btnPickerNavigate',
    'toastContainer',
  ];
  ids.forEach((id) => {
    els[id] = document.getElementById(id);
  });
}

function populateStaticControls() {
  // Quick prompt buttons
  els.quickPrompts.innerHTML = QUICK_PROMPTS.map(
    (p) => `<button type="button" class="quick-chip" data-prompt="${escapeHtml(p)}">${escapeHtml(p)}</button>`
  ).join('');

  // Distance select
  els.filterDistance.innerHTML = DISTANCE_PRESETS.map(
    (d) => `<option value="${d.value}">${escapeHtml(d.label)}</option>`
  ).join('');
  els.filterDistance.value = '1000';
  if (!DISTANCE_PRESETS.some((d) => d.value === 1000)) {
    const opt = document.createElement('option');
    opt.value = '1000';
    opt.textContent = '1 公里（約 13 分鐘）';
    els.filterDistance.insertBefore(opt, els.filterDistance.children[3] || null);
    els.filterDistance.value = '1000';
  }

  // Cuisine pills in manual panel
  els.manualCuisinePills.innerHTML = CUISINE_CATALOG.map(
    (c) => `<button type="button" class="cuisine-pill" data-cuisine="${c.id}">${c.emoji} ${escapeHtml(c.label)}</button>`
  ).join('');

  // Gemini models select
  els.selectGeminiModel.innerHTML = GEMINI_MODELS.map(
    (m) => `<option value="${m.id}">${escapeHtml(m.label)}</option>`
  ).join('');
  els.selectGeminiModel.value = state.geminiModel;
}

function updateAiStatusUI() {
  const hasKey = Boolean(state.apiKey && state.apiKey.trim());
  els.aiStatusDot.classList.toggle('is-ai', hasKey);
  els.aiStatusLabel.textContent = hasKey ? 'Gemini AI 就緒' : 'AI 設定（規則降級）';
  els.btnParseText.textContent = hasKey ? 'Gemini AI 解析' : '解析並篩選';
}

function updateSourceUI() {
  els.btnSourceOsm.classList.toggle('is-active', state.dataSource === 'osm');
  els.btnSourceDemo.classList.toggle('is-active', state.dataSource === 'demo');

  const isDemo = state.dataSource === 'demo';
  els.dataSourcePill.textContent = isDemo ? '完整示範資料' : '真實 OSM 資料';
  els.dataSourcePill.classList.toggle('is-demo', isDemo);

  els.dataNotice.classList.toggle('is-demo', isDemo);
  if (isDemo) {
    els.dataNotice.innerHTML = `
      <span><strong>目前為「完整示範資料」模式：</strong>系統已以你選定的位置為中心生成 18 間模擬店家，方便完整體驗星等評分、價位預算與口味篩選。</span>
      <button type="button" class="link-btn" id="btnQuickSwitchOsm">切回真實 OpenStreetMap</button>
    `;
    document.getElementById('btnQuickSwitchOsm')?.addEventListener('click', () => setDataSource('osm'));
  } else {
    els.dataNotice.innerHTML = `
      <span><strong>資料誠實說明：</strong>真實 OpenStreetMap 圖資免費且免 Key，可取得店名、座標與部分營業時間/外帶/素食標籤；但原生<strong>無星等評分與精確價位</strong>，缺失欄位會誠實標註「未提供」。</span>
      <button type="button" class="link-btn" id="btnQuickSwitchDemo">想試完整評分/價位篩選？切到示範資料</button>
    `;
    document.getElementById('btnQuickSwitchDemo')?.addEventListener('click', () => setDataSource('demo'));
  }
}

function updateLocationUI() {
  if (state.locationStatus === 'gps') {
    els.locationTitle.textContent = '已取得你的真實定位';
    els.locationMeta.textContent = `${state.locationLabel}（${formatCoordinates(state.location.lat, state.location.lng)}）`;
  } else if (state.locationStatus === 'manual') {
    els.locationTitle.textContent = '已使用地圖手動選定的位置';
    els.locationMeta.textContent = `座標 ${formatCoordinates(state.location.lat, state.location.lng)} · 可隨時重新點擊地圖更換`;
  } else {
    els.locationTitle.textContent = `尚未取得你的定位（預設視野：${state.locationLabel}）`;
    els.locationMeta.textContent = '點右方「使用目前定位」授權，或點「點地圖設位置」直接在地圖上點選';
  }
}

function setPickMode(enabled) {
  state.pickMode = Boolean(enabled);
  els.btnPickOnMap.classList.toggle('is-active', state.pickMode);
  els.mapPickBanner.classList.toggle('hidden', !state.pickMode);
  mapCtrl?.setPickMode(state.pickMode);

  if (state.pickMode && window.innerWidth <= 960) {
    setMobileView('map');
    showToast('已切換到地圖，請直接點擊你要的位置');
  }
}

function setMobileView(view) {
  state.mobileView = view;
  els.workspace.classList.toggle('view-list', view === 'list');
  els.workspace.classList.toggle('view-map', view === 'map');
  els.btnTabList.classList.toggle('is-active', view === 'list');
  els.btnTabMap.classList.toggle('is-active', view === 'map');
  if (view === 'map') {
    mapCtrl?.invalidateSize();
  }
}

async function setDataSource(source) {
  if (state.dataSource === source) return;
  state.dataSource = source;
  saveStorage(STORAGE_KEYS.dataSource, source);
  state.selectedRestaurantId = null;
  updateSourceUI();
  await loadRestaurants();
}

async function loadRestaurants({ panMap = false } = {}) {
  state.loading = true;
  state.error = null;
  state.showAllResults = false;
  renderListState();

  try {
    if (state.dataSource === 'demo') {
      state.rawRestaurants = generateDemoRestaurants(state.location, parseOpeningHours);
      state.lastFetchInfo = { label: '動態示範資料（非真實店家）' };
    } else {
      const res = await fetchNearbyOsmRestaurants(
        state.location,
        Math.max(state.filters.maxDistanceMeters || 1000, 1500)
      );
      state.rawRestaurants = res.restaurants;
      state.lastFetchInfo = {
        label: res.fromCache ? 'OSM 快取' : res.mirrorUsed,
      };
    }

    if (panMap) {
      mapCtrl?.setUserLocation(
        state.location,
        state.filters.maxDistanceMeters || 1000,
        { pan: true, isReal: state.locationStatus !== 'default' }
      );
    }
  } catch (err) {
    state.rawRestaurants = [];
    state.error = err.message || '讀取店家資料失敗';
  } finally {
    state.loading = false;
    applyFiltersAndRender();
  }
}

function syncManualFormFromFilters() {
  const f = state.filters;
  const distStr = String(f.maxDistanceMeters || 1000);
  if (!Array.from(els.filterDistance.options).some((o) => o.value === distStr)) {
    const opt = document.createElement('option');
    opt.value = distStr;
    opt.textContent = `${formatDistance(Number(distStr))}（AI 解析）`;
    els.filterDistance.appendChild(opt);
  }
  els.filterDistance.value = distStr;
  els.filterPriceLevel.value = f.priceLevel || '';
  els.filterMaxBudget.value = f.maxBudget != null ? String(f.maxBudget) : '';
  els.filterMinRating.value = f.minRating != null ? String(f.minRating) : '';
  els.filterDiningMode.value = f.diningMode || '';
  els.filterOpenNow.checked = Boolean(f.openNow);
  els.filterVegetarian.checked = Boolean(f.dietary?.includes('vegetarian'));
  els.filterIncludeKw.value = (f.includeKeywords || []).join(', ');
  els.filterExcludeKw.value = (f.excludeKeywords || []).join(', ');
  els.filterStrictMode.checked = state.strictMode;

  document.querySelectorAll('#manualCuisinePills .cuisine-pill').forEach((btn) => {
    btn.classList.toggle('is-selected', f.cuisines.includes(btn.dataset.cuisine));
  });
}

function renderActiveChips() {
  const f = state.filters;
  const chips = [];

  if (f.maxDistanceMeters) {
    chips.push({
      label: `距離 ≤ ${formatDistance(f.maxDistanceMeters)}`,
      type: 'distance',
      removable: false,
    });
  }
  if (f.maxBudget) {
    chips.push({
      label: `預算 ≤ $${f.maxBudget}`,
      type: 'maxBudget',
      removable: true,
    });
  }
  if (f.priceLevel && PRICE_LEVELS[f.priceLevel]) {
    chips.push({
      label: `價位：${PRICE_LEVELS[f.priceLevel].label}`,
      type: 'priceLevel',
      removable: true,
    });
  }
  if (f.openNow) {
    chips.push({ label: '現在營業中', type: 'openNow', removable: true });
  }
  if (f.minRating) {
    chips.push({ label: `評分 ≥ ${f.minRating}★`, type: 'minRating', removable: true });
  }
  if (f.diningMode === 'takeaway') {
    chips.push({ label: '可外帶', type: 'diningMode', removable: true });
  } else if (f.diningMode === 'dine_in') {
    chips.push({ label: '可內用', type: 'diningMode', removable: true });
  }
  if (f.dietary?.includes('vegetarian')) {
    chips.push({ label: '素食友善', type: 'vegetarian', removable: true });
  }
  for (const cid of f.cuisines || []) {
    const info = CUISINE_BY_ID[cid];
    chips.push({
      label: `${info ? `${info.emoji} ${info.label}` : cid}`,
      type: 'cuisine',
      value: cid,
      removable: true,
    });
  }
  for (const kw of f.includeKeywords || []) {
    chips.push({ label: `偏好：${kw}`, type: 'include', value: kw, removable: true });
  }
  for (const kw of f.excludeKeywords || []) {
    chips.push({ label: `排除：${kw}`, type: 'exclude', value: kw, removable: true, exclude: true });
  }

  els.activeChips.innerHTML = chips
    .map(
      (c) => `
      <span class="chip ${c.exclude ? 'is-exclude' : ''} ${!c.removable ? 'is-neutral' : ''}">
        ${escapeHtml(c.label)}
        ${
          c.removable
            ? `<button type="button" data-remove-type="${c.type}" data-remove-val="${escapeHtml(c.value || '')}" aria-label="移除 ${escapeHtml(c.label)}">×</button>`
            : ''
        }
      </span>`
    )
    .join('');

  els.activeChips.querySelectorAll('button[data-remove-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      removeFilterChip(btn.dataset.removeType, btn.dataset.removeVal);
    });
  });
}

function removeFilterChip(type, value) {
  const f = state.filters;
  switch (type) {
    case 'maxBudget':
      f.maxBudget = null;
      break;
    case 'priceLevel':
      f.priceLevel = null;
      break;
    case 'openNow':
      f.openNow = false;
      break;
    case 'minRating':
      f.minRating = null;
      break;
    case 'diningMode':
      f.diningMode = null;
      break;
    case 'vegetarian':
      f.dietary = (f.dietary || []).filter((d) => d !== 'vegetarian');
      break;
    case 'cuisine':
      f.cuisines = f.cuisines.filter((c) => c !== value);
      break;
    case 'include':
      f.includeKeywords = f.includeKeywords.filter((k) => k !== value);
      break;
    case 'exclude':
      f.excludeKeywords = f.excludeKeywords.filter((k) => k !== value);
      break;
    default:
      break;
  }
  syncManualFormFromFilters();
  applyFiltersAndRender();
}

function renderInspector() {
  const parseRes = state.lastParseResult;
  if (!parseRes) return;

  els.inspectorModelLabel.textContent =
    parseRes.mode === 'gemini' ? `model: ${parseRes.modelUsed}` : 'mode: rule-based-fallback';

  if (state.inspectorTab === 'prompt') {
    els.inspectorCode.textContent = GEMINI_SYSTEM_PROMPT;
  } else {
    els.inspectorCode.textContent = JSON.stringify(state.filters, null, 2);
  }
}

function renderListState() {
  els.listLoading.classList.toggle('hidden', !state.loading);
  if (state.error) {
    els.listError.classList.remove('hidden');
    els.listError.innerHTML = `
      <div>${escapeHtml(state.error)}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-outline btn-sm" id="btnRetryOsm">重試連線</button>
        <button type="button" class="btn btn-primary btn-sm" id="btnFallbackDemo">改用完整示範資料</button>
      </div>
    `;
    document.getElementById('btnRetryOsm')?.addEventListener('click', () => loadRestaurants());
    document.getElementById('btnFallbackDemo')?.addEventListener('click', () => setDataSource('demo'));
    els.restaurantList.innerHTML = '';
  } else {
    els.listError.classList.add('hidden');
  }
}

function renderRestaurantCards() {
  const list = state.filteredRestaurants;
  const DEFAULT_DISPLAY_LIMIT = 80;
  const displayList = state.showAllResults ? list : list.slice(0, DEFAULT_DISPLAY_LIMIT);
  const hasMore = list.length > displayList.length;

  els.resultCount.textContent = String(list.length);
  els.mobileResultCount.textContent = String(list.length);
  els.btnRandomPick.disabled = list.length === 0;

  if (state.loading || state.error) {
    els.restaurantList.innerHTML = '';
    return;
  }

  if (list.length === 0) {
    els.restaurantList.innerHTML = `
      <div class="empty-state">
        <div class="empty-emoji">🥺</div>
        <h3>這個條件組合暫時找不到店家</h3>
        <p>可以試著放寬距離範圍、移除幾個排除條件，或開啟「完整示範資料」體驗更多選項。</p>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" id="btnEmptyExpand">放寬到 2 公里</button>
          <button type="button" class="btn btn-primary btn-sm" id="btnEmptyReset">重設所有條件</button>
        </div>
      </div>
    `;
    document.getElementById('btnEmptyExpand')?.addEventListener('click', async () => {
      state.filters.maxDistanceMeters = 2000;
      syncManualFormFromFilters();
      mapCtrl?.updateRadius(state.location, 2000);
      if (state.dataSource === 'osm') await loadRestaurants();
      else applyFiltersAndRender();
    });
    document.getElementById('btnEmptyReset')?.addEventListener('click', resetFilters);
    return;
  }

  els.restaurantList.innerHTML =
    displayList
      .map((r, idx) => {
      const walkMin = estimateWalkMinutes(r.distanceMeters);
      const cuisineLabels = r.cuisines
        .slice(0, 2)
        .map((id) => (CUISINE_BY_ID[id] ? `${CUISINE_BY_ID[id].emoji} ${CUISINE_BY_ID[id].label}` : id))
        .join(' · ');

      const openClass =
        r.openStatus.state === 'open'
          ? 'is-open'
          : r.openStatus.state === 'closed'
            ? 'is-closed'
            : 'is-missing';
      const openText =
        r.openStatus.state === 'open'
          ? '營業中'
          : r.openStatus.state === 'closed'
            ? '休息中'
            : '時間未提供';

      const ratingHtml =
        r.rating != null
          ? `<span class="metric">⭐ ${r.rating.toFixed(1)}（${r.reviewCount}）</span>`
          : `<span class="metric is-missing">星等未提供</span>`;

      const priceHtml =
        r.avgPrice != null
          ? `<span class="metric">💰 均消 $${r.avgPrice}</span>`
          : `<span class="metric is-missing">價位未提供</span>`;

      const navUrl = r.isDemo
        ? buildGoogleMapsSearchUrl(r.name.replace('（示範）', ''), r.lat, r.lng)
        : buildGoogleMapsDirectionsUrl(r.lat, r.lng, r.name, state.locationStatus !== 'default' ? state.location : null);

      const scoreClass = r.matchScore >= 75 ? '' : 'is-mid';

      return `
        <article class="restaurant-card ${r.id === state.selectedRestaurantId ? 'is-selected' : ''}" data-id="${escapeHtml(r.id)}">
          <div class="card-top">
            <div class="card-title-group">
              <div class="card-index ${r.isDemo ? 'is-demo' : ''}">${idx + 1}</div>
              <div>
                <h3 class="card-title">${escapeHtml(r.name)}</h3>
                <p class="card-sub">${escapeHtml(cuisineLabels || '餐飲店家')}</p>
              </div>
            </div>
            <span class="match-badge ${scoreClass}">匹配 ${r.matchScore}%</span>
          </div>

          <div class="card-metrics">
            <span class="metric">📏 ${formatDistance(r.distanceMeters)} · 步行約 ${walkMin} 分</span>
            <span class="metric ${openClass}">${escapeHtml(openText)}</span>
            ${ratingHtml}
            ${priceHtml}
          </div>

          <p class="card-desc">${escapeHtml(r.description)}</p>

          <div class="card-reasons">
            ${r.matchedReasons.map((rs) => `<span class="reason-pill">✓ ${escapeHtml(rs)}</span>`).join('')}
            ${r.missingNotes.map((mn) => `<span class="reason-pill is-note">ℹ ${escapeHtml(mn)}</span>`).join('')}
          </div>

          <div class="card-footer">
            <span class="card-address">${escapeHtml(r.address || 'OSM 未提供完整地址')}</span>
            <div class="card-links">
              ${
                r.osmUrl
                  ? `<a href="${escapeHtml(r.osmUrl)}" target="_blank" rel="noreferrer" class="btn btn-outline btn-xs" data-stop-card="1">OSM 圖資</a>`
                  : ''
              }
              <a href="${escapeHtml(navUrl)}" target="_blank" rel="noreferrer" class="btn btn-primary btn-xs" data-stop-card="1">
                ${r.isDemo ? '搜尋類似' : '導航'}
              </a>
            </div>
          </div>
        </article>
      `;
      })
      .join('') +
    (hasMore
      ? `<div class="empty-state" style="padding:18px 16px;">
          <p style="margin-bottom:10px;">目前先顯示最符合的前 ${displayList.length} 間（共有 ${list.length} 間），縮小距離或輸入條件可以更快找到！</p>
          <button type="button" class="btn btn-outline btn-sm" id="btnShowAllResults">展開全部 ${list.length} 間</button>
        </div>`
      : '');

  document.getElementById('btnShowAllResults')?.addEventListener('click', () => {
    state.showAllResults = true;
    renderRestaurantCards();
    mapCtrl?.renderRestaurants(state.filteredRestaurants, state.selectedRestaurantId);
  });

  els.restaurantList.querySelectorAll('.restaurant-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-stop-card]')) return;
      selectRestaurant(card.dataset.id, { fromMap: false });
    });
  });
}

function selectRestaurant(id, { fromMap = false } = {}) {
  state.selectedRestaurantId = id;
  els.restaurantList.querySelectorAll('.restaurant-card').forEach((card) => {
    card.classList.toggle('is-selected', card.dataset.id === id);
  });

  if (fromMap) {
    const targetCard = els.restaurantList.querySelector(`.restaurant-card[data-id="${CSS.escape(id)}"]`);
    targetCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } else {
    mapCtrl?.highlightRestaurant(id, { openPopup: true, pan: true });
    if (window.innerWidth <= 960) {
      setMobileView('map');
      setTimeout(() => mapCtrl?.highlightRestaurant(id, { openPopup: true, pan: true }), 180);
    }
  }
}

function applyFiltersAndRender() {
  // Recalculate distances cleanly relative to current location
  const withFreshDistance = state.rawRestaurants.map((r) => ({
    ...r,
    distanceMeters: haversineDistance(state.location.lat, state.location.lng, r.lat, r.lng),
  }));

  state.filteredRestaurants = filterAndScoreRestaurants(withFreshDistance, state.filters, {
    strictMode: state.strictMode,
  });

  renderActiveChips();
  renderListState();
  renderRestaurantCards();
  renderInspector();

  const mapList = state.showAllResults
    ? state.filteredRestaurants
    : state.filteredRestaurants.slice(0, 80);
  mapCtrl?.updateRadius(state.location, state.filters.maxDistanceMeters || 1000);
  mapCtrl?.renderRestaurants(mapList, state.selectedRestaurantId);
}

async function handlePromptSubmit(rawText) {
  const text = (rawText || '').trim();
  if (!text) {
    showToast('先輸入一句想吃的條件，或點下面的快速範例試試！');
    return;
  }

  els.btnParse.disabled = true;
  els.btnParseText.textContent = state.apiKey ? 'AI 解析中…' : '解析中…';

  try {
    const result = await parseUserQuery(text, {
      apiKey: state.apiKey,
      model: state.geminiModel,
    });
    state.lastParseResult = result;
    state.showAllResults = false;
    state.filters = { ...EMPTY_FILTERS, ...result.filters };
    syncManualFormFromFilters();

    // Feedback banner
    if (result.warning) {
      els.aiWarningBanner.textContent = result.warning;
      els.aiWarningBanner.classList.remove('hidden');
    } else {
      els.aiWarningBanner.classList.add('hidden');
    }

    const isGemini = result.mode === 'gemini';
    els.aiSummaryBar.classList.remove('hidden');
    els.aiSummaryBar.classList.toggle('is-rule', !isGemini);
    els.parseModeBadge.textContent = isGemini ? `✨ Gemini AI` : '規則式降級';
    els.parseModeBadge.classList.toggle('is-rule', !isGemini);
    els.aiSummaryText.textContent = state.filters.summary || '已完成條件解析並更新清單！';

    mapCtrl?.fitToRadius(state.location, state.filters.maxDistanceMeters || 1000);

    // If OSM mode and distance grew larger than cached 1500m, refetch
    if (state.dataSource === 'osm' && (state.filters.maxDistanceMeters || 1000) > 1500) {
      await loadRestaurants();
    } else {
      applyFiltersAndRender();
    }
  } finally {
    els.btnParse.disabled = false;
    updateAiStatusUI();
  }
}

function resetFilters() {
  state.filters = { ...EMPTY_FILTERS };
  state.lastParseResult = null;
  els.promptInput.value = '';
  els.aiSummaryBar.classList.add('hidden');
  els.aiWarningBanner.classList.add('hidden');
  els.inspectorPanel.classList.add('hidden');
  syncManualFormFromFilters();
  applyFiltersAndRender();
  showToast('已重設所有篩選條件');
}

async function handleLocateClick() {
  els.btnLocate.disabled = true;
  els.btnLocate.textContent = '定位中…';
  setPickMode(false);
  try {
    const pos = await requestBrowserLocation();
    state.location = { lat: pos.lat, lng: pos.lng };
    state.locationStatus = 'gps';
    state.locationLabel = pos.accuracy ? `精準度約 ±${pos.accuracy} 公尺` : '瀏覽器 GPS 定位';
    updateLocationUI();
    mapCtrl?.setUserLocation(
      state.location,
      state.filters.maxDistanceMeters || 1000,
      { pan: true, isReal: true }
    );
    showToast('定位成功！正在更新周邊店家');
    await loadRestaurants({ panMap: false });
  } catch (err) {
    showToast(err.message);
    setPickMode(true);
  } finally {
    els.btnLocate.disabled = false;
    els.btnLocate.textContent = '使用目前定位';
  }
}

async function handleManualMapPick(latlng) {
  state.location = { lat: latlng.lat, lng: latlng.lng };
  state.locationStatus = 'manual';
  state.locationLabel = '地圖手動選點';
  setPickMode(false);
  updateLocationUI();
  mapCtrl?.setUserLocation(
    state.location,
    state.filters.maxDistanceMeters || 1000,
    { pan: true, isReal: true }
  );
  showToast('已更新中心位置，正在重新載入周邊店家');
  await loadRestaurants({ panMap: false });
}

function openSettingsModal() {
  els.inputApiKey.value = state.apiKey;
  els.selectGeminiModel.value = state.geminiModel;
  els.settingsStatusText.textContent = state.apiKey
    ? `目前已設定 API Key（尾碼 …${state.apiKey.slice(-4)}），解析將優先呼叫 ${state.geminiModel}。`
    : '目前尚未設定 API Key，系統使用內建規則式降級解析器。';
  els.settingsModal.classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id)?.classList.add('hidden');
  if (id === 'pickerModal' && state.spinTimer) {
    clearTimeout(state.spinTimer);
    state.spinTimer = null;
  }
}

function openRandomPicker() {
  if (state.filteredRestaurants.length === 0) {
    showToast('目前沒有符合條件的店家可以抽選');
    return;
  }
  els.pickerModal.classList.remove('hidden');
  startPickerSpin();
}

function startPickerSpin() {
  const pool = state.filteredRestaurants;
  if (pool.length === 0) return;

  if (state.spinTimer) {
    clearTimeout(state.spinTimer);
    state.spinTimer = null;
  }

  els.pickerSlot.classList.remove('is-winner');
  els.pickerSlot.classList.add('is-spinning');
  els.pickerResultExtra.classList.add('hidden');
  els.btnPickerNavigate.classList.add('hidden');
  els.btnSpinAgain.disabled = true;
  els.pickerSub.textContent = `正在從 ${pool.length} 間符合條件的店家中挑選…`;

  const totalSteps = pool.length === 1 ? 4 : 18;
  let step = 0;

  const tick = () => {
    const picked =
      step === totalSteps - 1
        ? pool[Math.floor(Math.random() * pool.length)]
        : pool[step % pool.length];

    els.pickerSlotName.textContent = picked.name;
    els.pickerSlotMeta.textContent = `${formatDistance(picked.distanceMeters)} · 匹配度 ${picked.matchScore}%`;

    step += 1;
    if (step < totalSteps) {
      const delay = 55 + Math.pow(step / totalSteps, 2.2) * 220;
      state.spinTimer = setTimeout(tick, delay);
    } else {
      state.currentPicked = picked;
      els.pickerSlot.classList.remove('is-spinning');
      els.pickerSlot.classList.add('is-winner');
      els.btnSpinAgain.disabled = false;
      els.pickerSub.textContent = '🎉 決定好啦！今天累了就去吃這間吧：';
      els.pickerResultExtra.textContent = picked.description;
      els.pickerResultExtra.classList.remove('hidden');

      const navUrl = picked.isDemo
        ? buildGoogleMapsSearchUrl(picked.name.replace('（示範）', ''), picked.lat, picked.lng)
        : buildGoogleMapsDirectionsUrl(
            picked.lat,
            picked.lng,
            picked.name,
            state.locationStatus !== 'default' ? state.location : null
          );
      els.btnPickerNavigate.href = navUrl;
      els.btnPickerNavigate.textContent = picked.isDemo
        ? '在 Google 地圖搜尋類似店家'
        : '開啟 Google 地圖導航';
      els.btnPickerNavigate.classList.remove('hidden');

      selectRestaurant(picked.id, { fromMap: false });
      state.spinTimer = null;
    }
  };

  tick();
}

function attachEventListeners() {
  els.btnSourceOsm.addEventListener('click', () => setDataSource('osm'));
  els.btnSourceDemo.addEventListener('click', () => setDataSource('demo'));

  els.btnOpenSettings.addEventListener('click', openSettingsModal);
  els.btnSaveSettings.addEventListener('click', () => {
    state.apiKey = els.inputApiKey.value.trim();
    state.geminiModel = els.selectGeminiModel.value;
    saveStorage(STORAGE_KEYS.geminiApiKey, state.apiKey);
    saveStorage(STORAGE_KEYS.geminiModel, state.geminiModel);
    updateAiStatusUI();
    closeModal('settingsModal');
    showToast(state.apiKey ? '已儲存 Gemini API 設定' : '已切換回規則式降級模式');
  });
  els.btnClearApiKey.addEventListener('click', () => {
    els.inputApiKey.value = '';
    state.apiKey = '';
    saveStorage(STORAGE_KEYS.geminiApiKey, null);
    updateAiStatusUI();
    els.settingsStatusText.textContent = '已清除 API Key，目前使用規則式降級模式。';
    showToast('已清除 API Key');
  });

  els.btnLocate.addEventListener('click', handleLocateClick);
  els.btnPickOnMap.addEventListener('click', () => setPickMode(!state.pickMode));
  els.btnCancelPick.addEventListener('click', () => setPickMode(false));

  els.promptForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handlePromptSubmit(els.promptInput.value);
  });

  els.quickPrompts.querySelectorAll('.quick-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      els.promptInput.value = chip.dataset.prompt;
      handlePromptSubmit(chip.dataset.prompt);
    });
  });

  els.btnToggleJson.addEventListener('click', () => {
    const isHidden = els.inspectorPanel.classList.toggle('hidden');
    els.btnToggleJson.textContent = isHidden ? '檢視解析 JSON' : '收合解析 JSON';
    renderInspector();
  });

  document.querySelectorAll('.ins-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.inspectorTab = tab.dataset.insTab;
      document.querySelectorAll('.ins-tab').forEach((t) =>
        t.classList.toggle('is-active', t === tab)
      );
      renderInspector();
    });
  });

  els.btnCopyJson.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(els.inspectorCode.textContent);
      showToast('已複製到剪貼簿');
    } catch {
      showToast('瀏覽器不支援自動複製，請手動選取文字');
    }
  });

  els.btnToggleManual.addEventListener('click', () => {
    const isHidden = els.manualFiltersPanel.classList.toggle('hidden');
    els.btnToggleManual.textContent = isHidden ? '進階篩選' : '收合進階篩選';
  });

  els.btnResetFilters.addEventListener('click', resetFilters);
  els.btnRandomPick.addEventListener('click', openRandomPicker);
  els.btnSpinAgain.addEventListener('click', startPickerSpin);
  els.btnRefreshData.addEventListener('click', () => loadRestaurants());

  // Manual filter bindings
  els.filterDistance.addEventListener('change', async () => {
    state.filters.maxDistanceMeters = Number(els.filterDistance.value) || 1000;
    if (state.dataSource === 'osm' && state.filters.maxDistanceMeters > 1500) {
      await loadRestaurants();
    } else {
      applyFiltersAndRender();
    }
  });

  els.filterPriceLevel.addEventListener('change', () => {
    state.filters.priceLevel = els.filterPriceLevel.value || null;
    applyFiltersAndRender();
  });

  els.filterMaxBudget.addEventListener('input', () => {
    const val = parseInt(els.filterMaxBudget.value, 10);
    state.filters.maxBudget = Number.isFinite(val) && val > 0 ? val : null;
    applyFiltersAndRender();
  });

  els.filterMinRating.addEventListener('change', () => {
    const val = parseFloat(els.filterMinRating.value);
    state.filters.minRating = Number.isFinite(val) ? val : null;
    applyFiltersAndRender();
  });

  els.filterDiningMode.addEventListener('change', () => {
    state.filters.diningMode = els.filterDiningMode.value || null;
    applyFiltersAndRender();
  });

  els.filterOpenNow.addEventListener('change', () => {
    state.filters.openNow = els.filterOpenNow.checked;
    applyFiltersAndRender();
  });

  els.filterVegetarian.addEventListener('change', () => {
    state.filters.dietary = els.filterVegetarian.checked ? ['vegetarian'] : [];
    applyFiltersAndRender();
  });

  els.filterStrictMode.addEventListener('change', () => {
    state.strictMode = els.filterStrictMode.checked;
    saveStorage(STORAGE_KEYS.strictFilter, state.strictMode);
    applyFiltersAndRender();
  });

  const parseKwList = (raw) =>
    raw
      .split(/[,，、\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);

  els.filterIncludeKw.addEventListener('input', () => {
    state.filters.includeKeywords = parseKwList(els.filterIncludeKw.value);
    applyFiltersAndRender();
  });

  els.filterExcludeKw.addEventListener('input', () => {
    state.filters.excludeKeywords = parseKwList(els.filterExcludeKw.value);
    applyFiltersAndRender();
  });

  els.manualCuisinePills.querySelectorAll('.cuisine-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      const id = pill.dataset.cuisine;
      if (state.filters.cuisines.includes(id)) {
        state.filters.cuisines = state.filters.cuisines.filter((c) => c !== id);
      } else {
        state.filters.cuisines = [...state.filters.cuisines, id];
      }
      pill.classList.toggle('is-selected', state.filters.cuisines.includes(id));
      applyFiltersAndRender();
    });
  });

  // Mobile view switch
  els.btnTabList.addEventListener('click', () => setMobileView('list'));
  els.btnTabMap.addEventListener('click', () => setMobileView('map'));

  // Modal closes
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop.id);
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal('settingsModal');
      closeModal('pickerModal');
      setPickMode(false);
    }
  });
}

async function init() {
  bindElements();
  populateStaticControls();
  updateAiStatusUI();
  updateSourceUI();
  updateLocationUI();
  syncManualFormFromFilters();
  attachEventListeners();

  mapCtrl = new RestaurantMap('map', {
    onPickLocation: handleManualMapPick,
    onSelectRestaurant: selectRestaurant,
  });
  mapCtrl.init(state.location, state.filters.maxDistanceMeters || 1000);

  await loadRestaurants({ panMap: false });
}

init();
