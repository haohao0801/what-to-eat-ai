import { CUISINE_CATALOG } from './constants.js';
import { haversineDistance } from './location.js';

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const memoryCache = new Map();

const DAY_INDEX = {
  su: 0,
  mo: 1,
  tu: 2,
  we: 3,
  th: 4,
  fr: 5,
  sa: 6,
};

function expandDayPart(part) {
  const clean = part.trim().toLowerCase();
  if (!clean) return [];
  if (clean === 'daily' || clean === 'mo-su') return [0, 1, 2, 3, 4, 5, 6];

  const days = new Set();
  for (const token of clean.split(',')) {
    const t = token.trim();
    const rangeMatch = t.match(/^(su|mo|tu|we|th|fr|sa)\s*-\s*(su|mo|tu|we|th|fr|sa)$/);
    if (rangeMatch) {
      let cur = DAY_INDEX[rangeMatch[1]];
      const end = DAY_INDEX[rangeMatch[2]];
      let guard = 0;
      while (guard < 8) {
        days.add(cur);
        if (cur === end) break;
        cur = (cur + 1) % 7;
        guard += 1;
      }
    } else if (t in DAY_INDEX) {
      days.add(DAY_INDEX[t]);
    }
  }
  return Array.from(days);
}

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * 解析常見的 OpenStreetMap opening_hours 格式。
 * 無法確定的格式一律誠實回傳 state: 'unknown'，不亂猜。
 */
export function parseOpeningHours(raw, now = new Date()) {
  if (!raw || typeof raw !== 'string') {
    return { state: 'unknown', label: 'OSM 未提供營業時間' };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { state: 'unknown', label: 'OSM 未提供營業時間' };
  }

  if (/^24\/7$/i.test(trimmed)) {
    return { state: 'open', label: '24 小時營業中' };
  }

  const today = now.getDay();
  const yesterday = (today + 6) % 7;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const rules = trimmed.split(';').map((r) => r.trim()).filter(Boolean);
  let parsedAnyRule = false;
  let explicitlyClosedToday = false;
  let isOpen = false;

  for (const rule of rules) {
    // Handle day off rule like "Mo off" or "We-Th off"
    const offMatch = rule.match(/^([A-Za-z,\-\s]+)\s+off$/i);
    if (offMatch) {
      const days = expandDayPart(offMatch[1]);
      if (days.length > 0) {
        parsedAnyRule = true;
        if (days.includes(today)) {
          explicitlyClosedToday = true;
        }
        continue;
      }
    }

    // Standard rule: optional day part + one or more HH:MM-HH:MM ranges
    const fullMatch = rule.match(/^([A-Za-z,\-\s]+?)?\s*(\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}(?:\s*,\s*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2})*)$/);
    if (!fullMatch) continue;

    const dayPart = (fullMatch[1] || '').trim();
    const timePart = fullMatch[2].trim();
    const days = dayPart ? expandDayPart(dayPart) : [0, 1, 2, 3, 4, 5, 6];
    if (days.length === 0) continue;

    parsedAnyRule = true;
    const ranges = timePart.split(',').map((s) => s.trim());

    for (const range of ranges) {
      const pair = range.match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
      if (!pair) continue;
      const start = toMinutes(pair[1]);
      const end = toMinutes(pair[2]);

      if (end > start) {
        if (days.includes(today) && nowMinutes >= start && nowMinutes < end) {
          isOpen = true;
        }
      } else if (end < start) {
        // Overnight range (e.g. 17:00-02:00)
        if (days.includes(today) && nowMinutes >= start) {
          isOpen = true;
        }
        if (days.includes(yesterday) && nowMinutes < end) {
          isOpen = true;
        }
      } else {
        // 00:00-00:00 treated as 24h
        if (days.includes(today)) isOpen = true;
      }
    }
  }

  if (!parsedAnyRule) {
    return { state: 'unknown', label: `時間格式待確認（${trimmed}）` };
  }
  if (explicitlyClosedToday && !isOpen) {
    return { state: 'closed', label: '今日公休 / 目前休息中' };
  }
  if (isOpen) {
    return { state: 'open', label: '目前營業中' };
  }
  return { state: 'closed', label: '目前非營業時間' };
}

function inferCuisinesFromTags(tags, name) {
  const found = new Set();
  const rawCuisine = (tags.cuisine || '').toLowerCase();
  const cuisineTokens = rawCuisine
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const amenity = (tags.amenity || '').toLowerCase();
  const lowerName = (name || '').toLowerCase();

  for (const cat of CUISINE_CATALOG) {
    if (cat.osmMatches.some((m) => cuisineTokens.includes(m))) {
      found.add(cat.id);
      continue;
    }
    if (cat.nameHints.some((hint) => lowerName.includes(hint.toLowerCase()))) {
      found.add(cat.id);
    }
  }

  if (amenity === 'cafe' || amenity === 'ice_cream') found.add('cafe');
  if (amenity === 'juice_bar') found.add('drinks');
  const shop = (tags.shop || '').toLowerCase();
  if (shop === 'bakery' || shop === 'pastry') {
    found.add('brunch');
    found.add('cafe');
  } else if (shop === 'coffee' || shop === 'ice_cream' || shop === 'confectionery') {
    found.add('cafe');
  } else if (shop === 'tea' || shop === 'beverages') {
    found.add('drinks');
  } else if (shop === 'deli') {
    found.add('taiwanese');
  }
  if (tags['diet:vegetarian'] === 'yes' || tags['diet:vegetarian'] === 'only' || tags['diet:vegan'] === 'only') {
    found.add('vegetarian');
  }

  return Array.from(found);
}

function buildAddress(tags) {
  if (tags['addr:full']) return tags['addr:full'];
  const parts = [
    tags['addr:city'],
    tags['addr:district'] || tags['addr:suburb'],
    tags['addr:street'],
    tags['addr:housenumber'],
  ].filter(Boolean);
  if (parts.length > 0) return parts.join('');
  return null;
}

function normalizeOsmElement(element, center) {
  const tags = element.tags || {};
  const name = tags['name:zh-Hant'] || tags['name:zh'] || tags.name || tags['name:en'];
  if (!name || !name.trim()) return null;

  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const cuisines = inferCuisinesFromTags(tags, name);
  const openingHoursRaw = tags.opening_hours || null;
  const openStatus = parseOpeningHours(openingHoursRaw);
  const address = buildAddress(tags);

  let dineIn = null;
  if (tags.indoor_seating === 'yes' || tags.outdoor_seating === 'yes') dineIn = 'yes';
  else if (tags.indoor_seating === 'no' && tags.outdoor_seating === 'no') dineIn = 'no';
  else if (tags.amenity === 'restaurant' || tags.amenity === 'cafe') dineIn = 'yes';

  let takeaway = null;
  if (tags.takeaway === 'yes' || tags.takeaway === 'only') takeaway = 'yes';
  else if (tags.takeaway === 'no') takeaway = 'no';

  let vegetarian = null;
  if (tags['diet:vegetarian'] === 'only' || tags['diet:vegan'] === 'only') vegetarian = 'only';
  else if (tags['diet:vegetarian'] === 'yes' || tags['diet:vegan'] === 'yes' || cuisines.includes('vegetarian')) {
    vegetarian = 'yes';
  } else if (tags['diet:vegetarian'] === 'no') {
    vegetarian = 'no';
  }

  const descriptionParts = [];
  if (tags.cuisine) descriptionParts.push(`OSM 料理標記：${tags.cuisine}`);
  if (tags.amenity === 'fast_food') descriptionParts.push('快餐 / 小吃類型');
  if (tags.amenity === 'cafe') descriptionParts.push('咖啡 / 甜點類型');
  if (tags.amenity === 'food_court') descriptionParts.push('美食街');
  if (tags.amenity === 'ice_cream') descriptionParts.push('冰品甜點');
  if (tags.amenity === 'bar' || tags.amenity === 'pub') descriptionParts.push('居酒屋 / 餐酒館');
  if (tags.shop === 'bakery') descriptionParts.push('烘焙 / 麵包');
  if (tags.shop === 'pastry' || tags.shop === 'confectionery') descriptionParts.push('甜點 / 糕點');
  if (tags.shop === 'tea' || tags.shop === 'beverages') descriptionParts.push('茶飲 / 手搖飲');
  if (tags.shop === 'deli') descriptionParts.push('熟食 / 便當');
  if (tags.shop === 'coffee') descriptionParts.push('咖啡專賣');

  const derivedTags = [];
  if (vegetarian === 'only') derivedTags.push('全素食友善');
  else if (vegetarian === 'yes') derivedTags.push('素食友善');
  if (takeaway === 'yes') derivedTags.push('可外帶');
  if (dineIn === 'yes') derivedTags.push('可內用');
  if (tags.outdoor_seating === 'yes') derivedTags.push('戶外座位');
  if (tags.delivery === 'yes') derivedTags.push('可外送');
  if (tags.wheelchair === 'yes') derivedTags.push('無障礙友善');

  return {
    id: `osm-${element.type}-${element.id}`,
    name: name.trim(),
    lat,
    lng,
    distanceMeters: haversineDistance(center.lat, center.lng, lat, lng),
    cuisines,
    avgPrice: null, // OSM 原生無精確價位，誠實保留為 null
    priceLevel: null,
    rating: null, // OSM 原生無星等評分，誠實保留為 null
    reviewCount: null,
    openingHoursRaw,
    hoursLabel: openingHoursRaw || 'OSM 未提供營業時間',
    openStatus,
    dineIn,
    takeaway,
    vegetarian,
    tags: derivedTags,
    description: descriptionParts.join(' · ') || '資料來自 OpenStreetMap 社群協作圖資。',
    address,
    phone: tags.phone || tags['contact:phone'] || null,
    website: tags.website || tags['contact:website'] || null,
    source: 'osm',
    isDemo: false,
    osmUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`,
    searchText: `${name} ${tags.cuisine || ''} ${tags.description || ''} ${derivedTags.join(' ')} ${cuisines.join(' ')}`.toLowerCase(),
  };
}

function makeCacheKey(center, radiusMeters) {
  const latKey = center.lat.toFixed(3);
  const lngKey = center.lng.toFixed(3);
  const rKey = Math.max(1000, Math.ceil(radiusMeters / 500) * 500);
  return `v2_${latKey}_${lngKey}_${rKey}`;
}

export async function fetchNearbyOsmRestaurants(center, radiusMeters = 2000) {
  const queryRadius = Math.min(Math.max(radiusMeters, 1200), 2500);
  const key = makeCacheKey(center, queryRadius);

  if (memoryCache.has(key)) {
    const cached = memoryCache.get(key);
    return {
      restaurants: cached.map((r) => ({
        ...r,
        distanceMeters: haversineDistance(center.lat, center.lng, r.lat, r.lng),
        openStatus: parseOpeningHours(r.openingHoursRaw),
      })),
      fromCache: true,
      mirrorUsed: '快取資料',
    };
  }

  // 移除原本 180 筆上限（Overpass 會依 ID 截斷，導致台北市很多很近的店家被切掉）
  // 同時補上台灣常見的烘焙、甜點、茶飲、熟食、餐酒館等 shop / amenity 標籤
  const amenityRegex = '^(restaurant|cafe|fast_food|food_court|ice_cream|bistro|bar|pub|juice_bar)$';
  const shopRegex = '^(bakery|pastry|confectionery|deli|coffee|tea|beverages|ice_cream)$';
  const query = `[out:json][timeout:25];(node["amenity"~"${amenityRegex}"](around:${queryRadius},${center.lat},${center.lng});way["amenity"~"${amenityRegex}"](around:${queryRadius},${center.lat},${center.lng});node["shop"~"${shopRegex}"](around:${queryRadius},${center.lat},${center.lng});way["shop"~"${shopRegex}"](around:${queryRadius},${center.lat},${center.lng}););out tags center;`;

  let lastError = null;

  for (const mirror of OVERPASS_MIRRORS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const url = `${mirror}?data=${encodeURIComponent(query)}`;
      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const rawText = await response.text();
      const trimmedText = rawText.trim();
      if (!trimmedText.startsWith('{')) {
        const remarkMatch = trimmedText.match(/<remark[^>]*>([\s\S]*?)<\/remark>/i);
        const hint = remarkMatch ? remarkMatch[1].trim() : '伺服器回傳非 JSON（可能忙碌或限流）';
        throw new Error(hint);
      }

      const data = JSON.parse(trimmedText);
      const elements = Array.isArray(data?.elements) ? data.elements : [];
      if (elements.length === 0 && data?.remark) {
        throw new Error(`Overpass 忙碌中（${data.remark}）`);
      }

      const dedupe = new Map();
      for (const el of elements) {
        const normalized = normalizeOsmElement(el, center);
        if (!normalized) continue;
        // Deduplicate identical names within very close range
        const nameKey = normalized.name.toLowerCase();
        if (!dedupe.has(nameKey) || normalized.distanceMeters < dedupe.get(nameKey).distanceMeters) {
          dedupe.set(nameKey, normalized);
        }
      }

      const restaurants = Array.from(dedupe.values()).sort(
        (a, b) => a.distanceMeters - b.distanceMeters
      );

      memoryCache.set(key, restaurants);
      return {
        restaurants,
        fromCache: false,
        mirrorUsed: new URL(mirror).hostname,
      };
    } catch (err) {
      clearTimeout(timer);
      console.warn(`[Overpass] ${mirror} 失敗:`, err?.message || err);
      lastError = err;
    }
  }

  throw new Error(
    `OpenStreetMap 伺服器暫時忙碌或無法連線（${lastError?.message || '未知錯誤'}）。你可以稍後重試，或先切換「完整示範資料」繼續操作！`
  );
}
