import {
  CUISINE_BY_ID,
  CUISINE_CATALOG,
  EMPTY_FILTERS,
  GEMINI_SYSTEM_PROMPT,
  PRICE_LEVELS,
} from './constants.js';

const VALID_CUISINE_IDS = new Set(CUISINE_CATALOG.map((c) => c.id));
const VALID_PRICE_LEVELS = new Set(['budget', 'mid', 'upscale']);
const VALID_DINING_MODES = new Set(['dine_in', 'takeaway', 'either']);

function uniqueStrings(arr) {
  if (!Array.isArray(arr)) return [];
  return Array.from(
    new Set(
      arr
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean)
    )
  );
}

export function normalizeFilterSchema(raw, fallbackDistance = EMPTY_FILTERS.maxDistanceMeters) {
  const obj = raw && typeof raw === 'object' ? raw : {};

  let maxDistanceMeters =
    typeof obj.maxDistanceMeters === 'number' && Number.isFinite(obj.maxDistanceMeters) && obj.maxDistanceMeters > 0
      ? Math.min(Math.max(Math.round(obj.maxDistanceMeters), 100), 5000)
      : fallbackDistance;

  let maxBudget =
    typeof obj.maxBudget === 'number' && Number.isFinite(obj.maxBudget) && obj.maxBudget > 0
      ? Math.round(obj.maxBudget)
      : null;

  const priceLevel =
    typeof obj.priceLevel === 'string' && VALID_PRICE_LEVELS.has(obj.priceLevel)
      ? obj.priceLevel
      : null;

  const cuisines = uniqueStrings(obj.cuisines).filter((id) => VALID_CUISINE_IDS.has(id));
  const includeKeywords = uniqueStrings(obj.includeKeywords).slice(0, 8);
  const excludeKeywords = uniqueStrings(obj.excludeKeywords).slice(0, 8);
  const openNow = Boolean(obj.openNow);

  const minRating =
    typeof obj.minRating === 'number' && Number.isFinite(obj.minRating)
      ? Math.min(Math.max(Number(obj.minRating.toFixed(1)), 1), 5)
      : null;

  const diningMode =
    typeof obj.diningMode === 'string' && VALID_DINING_MODES.has(obj.diningMode)
      ? obj.diningMode
      : null;

  const dietary = uniqueStrings(obj.dietary).filter((d) => d === 'vegetarian');
  const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';

  return {
    maxDistanceMeters,
    maxBudget,
    priceLevel,
    cuisines,
    includeKeywords,
    excludeKeywords,
    openNow,
    minRating,
    diningMode,
    dietary,
    summary,
  };
}

function buildRuleSummary(filters) {
  const parts = [];
  if (filters.maxDistanceMeters) {
    const label =
      filters.maxDistanceMeters >= 1000
        ? `${(filters.maxDistanceMeters / 1000).toFixed(filters.maxDistanceMeters % 1000 === 0 ? 0 : 1)} 公里內`
        : `${filters.maxDistanceMeters} 公尺內`;
    parts.push(label);
  }
  if (filters.maxBudget) {
    parts.push(`預算 $${filters.maxBudget} 以內`);
  } else if (filters.priceLevel && PRICE_LEVELS[filters.priceLevel]) {
    parts.push(PRICE_LEVELS[filters.priceLevel].label);
  }
  if (filters.openNow) parts.push('現在營業中');
  if (filters.dietary.includes('vegetarian')) parts.push('素食友善');
  if (filters.diningMode === 'takeaway') parts.push('可外帶');
  if (filters.diningMode === 'dine_in') parts.push('可內用');
  if (filters.minRating) parts.push(`${filters.minRating} 星以上`);
  if (filters.cuisines.length > 0) {
    parts.push(filters.cuisines.map((id) => CUISINE_BY_ID[id]?.label || id).join('、'));
  }
  if (filters.includeKeywords.length > 0) {
    parts.push(`偏好「${filters.includeKeywords.join('、')}」`);
  }
  if (filters.excludeKeywords.length > 0) {
    parts.push(`排除「${filters.excludeKeywords.join('、')}」`);
  }
  if (parts.length === 0) {
    return '先幫你列出周圍符合距離的餐點，隨時可再補充需求喔！';
  }
  return `已整理你的需求：${parts.join('・')}。`;
}

/**
 * 規則式降級解析器（當未提供 Gemini API Key 或 API 暫時無法連線時自動啟用）。
 * 與 Gemini 模式回傳完全相同的 JSON Schema。
 */
export function parseWithRules(text) {
  const input = (text || '').trim();
  if (!input) {
    const empty = { ...EMPTY_FILTERS, summary: '請輸入想吃的條件，或直接瀏覽周圍店家。' };
    return empty;
  }

  let maxDistanceMeters = null;
  // Walking time (e.g. 走路10分鐘 / 步行5分)
  const walkMatch = input.match(/(?:走路|步行)\s*(\d+(?:\.\d+)?)\s*分/);
  if (walkMatch) {
    maxDistanceMeters = Math.round(parseFloat(walkMatch[1]) * 80);
  }
  // Explicit km (e.g. 1.5公里 / 1km)
  const kmMatch = input.match(/(\d+(?:\.\d+)?)\s*(?:公里|km|KM)/);
  if (kmMatch) {
    maxDistanceMeters = Math.round(parseFloat(kmMatch[1]) * 1000);
  }
  // Explicit meters (e.g. 500公尺 / 800m)
  const mMatch = input.match(/(\d{2,4})\s*(?:公尺|米|m\b|M\b)/);
  if (mMatch) {
    maxDistanceMeters = Math.round(parseFloat(mMatch[1]));
  }
  if (maxDistanceMeters === null && /很近|附近|樓下|旁邊/.test(input)) {
    maxDistanceMeters = 500;
  }

  // Budget parsing
  let maxBudget = null;
  const budgetMatch =
    input.match(/預算[^\d]{0,4}(\d{2,4})/) ||
    input.match(/(\d{2,4})\s*(?:元|塊|塊錢|nt|\$)\s*(?:以內|內|以下|左右)?/i) ||
    input.match(/(?:不超過|低於|最多|上限)\s*\$?(\d{2,4})/) ||
    input.match(/\$\s*(\d{2,4})/);
  if (budgetMatch) {
    const num = parseInt(budgetMatch[1], 10);
    if (num >= 30 && num <= 5000) maxBudget = num;
  }

  let priceLevel = null;
  if (/平價|便宜|省錢|銅板|月底|窮|不想吃太貴|不要太貴|別太貴|划算|親民/.test(input)) {
    priceLevel = 'budget';
  } else if (/聚餐|大餐|高級|慶祝|犒賞|約會/.test(input)) {
    priceLevel = 'upscale';
  } else if (/中價|普通價位/.test(input)) {
    priceLevel = 'mid';
  } else if (maxBudget !== null) {
    if (maxBudget <= 150) priceLevel = 'budget';
    else if (maxBudget <= 350) priceLevel = 'mid';
    else priceLevel = 'upscale';
  }

  // Rating
  let minRating = null;
  const ratingMatch = input.match(/(\d(?:\.\d)?)\s*(?:顆星|星|分)\s*(?:以上|\+)?/);
  if (ratingMatch) {
    const val = parseFloat(ratingMatch[1]);
    if (val >= 1 && val <= 5) minRating = val;
  } else if (/高評價|評價好|評分高/.test(input)) {
    minRating = 4.2;
  }

  // Open now
  const openNow = /現在有開|營業中|開著|有開|現在吃|馬上吃|立刻吃|宵夜|半夜|深夜/.test(input);

  // Dining mode
  let diningMode = null;
  const wantsTakeaway = /外帶|帶著走|打包|帶回|外送/.test(input);
  const wantsDineIn = /內用|坐著吃|坐下來|店內/.test(input);
  if (wantsTakeaway && !wantsDineIn) diningMode = 'takeaway';
  else if (wantsDineIn && !wantsTakeaway) diningMode = 'dine_in';
  else if (wantsTakeaway && wantsDineIn) diningMode = 'either';

  // Dietary
  const dietary = [];
  if (/素食|蔬食|吃素|全素|蛋奶素|五辛素|素\b/.test(input)) {
    dietary.push('vegetarian');
  }

  // Negations / Exclusions (check BEFORE positive cues!)
  const excludeSet = new Set();
  const includeSet = new Set();

  if (/不要辣|不吃辣|別太辣|怕辣|不辣|別辣|清淡一點/.test(input)) {
    excludeSet.add('辣');
  }
  if (/不要太油|不想吃太油|不油|別太油|不要油膩|清爽不油膩|清淡/.test(input)) {
    excludeSet.add('油');
    excludeSet.add('炸');
  }
  if (/不要炸|不吃炸|別吃炸/.test(input)) {
    excludeSet.add('炸');
  }
  if (/不要吃麵|不想吃麵|不吃麵|別吃麵|不要麵/.test(input)) {
    excludeSet.add('麵');
  }
  if (/不要吃飯|不想吃飯|不吃飯|別吃飯/.test(input)) {
    excludeSet.add('飯');
  }
  if (/不吃牛|不要牛|不想吃牛/.test(input)) {
    excludeSet.add('牛');
  }
  if (/不吃豬|不要豬|不想吃豬/.test(input)) {
    excludeSet.add('豬');
  }
  if (/不吃海鮮|不要海鮮|對海鮮過敏/.test(input)) {
    excludeSet.add('海鮮');
  }
  if (/不要太甜|不甜|無糖/.test(input)) {
    excludeSet.add('甜');
  }

  // Generic negation regex e.g. "不要吃XX", "不想吃XX", "排除XX"
  const genericNeg = input.matchAll(/(?:不要吃|不想吃|不吃|排除|別吃)([^\s，,、。；;]{1,3})/g);
  for (const m of genericNeg) {
    const token = m[1].replace(/[的了啦喔啊吧太]/g, '').trim();
    if (token && token.length <= 2 && !/貴|多|遠/.test(token)) {
      excludeSet.add(token);
    }
  }

  // Clean out negated fragments so positive cuisine matcher won't falsely match them
  const positiveText = input
    .replace(/(?:不要吃|不想吃|不吃|別吃|排除|不要|別太|不要太)[^\s，,、。；;]{1,4}/g, ' ')
    .replace(/不辣|不油|不甜/g, ' ');

  const cuisines = new Set();
  const cuisineKeywords = [
    ['taiwanese', /台式|台灣|小吃|滷肉飯|魯肉飯|雞肉飯|便當|排骨/],
    ['japanese', /日式|日本|拉麵|壽司|烏龍|丼飯|定食|咖哩|居酒屋/],
    ['korean', /韓式|韓國|石鍋|拌飯|泡菜|部隊鍋|韓式炸雞/],
    ['chinese', /中式|港式|茶餐廳|燒臘|水餃|餃子|小籠包|鍋貼|點心|粥/],
    ['noodles', /麵食|吃麵|湯麵|乾麵|牛肉麵|拉麵|烏龍|河粉|米線|意麵/],
    ['hotpot', /火鍋|小火鍋|鍋物|涮涮鍋|滷味|麻辣鍋|湯鍋/],
    ['bbq', /燒烤|烤肉|串燒|鹹酥雞|鹽酥雞|炸雞|炸物|雞排|鐵板燒/],
    ['italian', /義式|義大利|披薩|比薩|義大利麵|燉飯/],
    ['western', /西式|美式|漢堡|牛排|排餐|三明治|薯條/],
    ['southeast_asian', /東南亞|泰式|越南|越式|打拋|河粉|南洋|印度|咖哩/],
    ['brunch', /早午餐|早餐|輕食|蛋餅|吐司|貝果|沙拉/],
    ['cafe', /咖啡|甜點|蛋糕|豆花|冰|鬆餅|午茶|下午茶/],
    ['drinks', /手搖|飲料|珍奶|珍珠|奶茶|茶飲|果汁/],
    ['vegetarian', /素食|蔬食|吃素|健康餐|水煮/],
  ];

  for (const [id, regex] of cuisineKeywords) {
    if (regex.test(positiveText)) {
      if (id === 'noodles' && excludeSet.has('麵')) continue;
      if (id === 'bbq' && excludeSet.has('炸') && !/燒烤|烤肉|串燒/.test(positiveText)) continue;
      cuisines.add(id);
    }
  }

  // Positive preference keywords
  const positiveKeywords = [
    '清爽',
    '清淡',
    '湯品',
    '湯',
    '熱騰騰',
    '熱食',
    '便當',
    '水餃',
    '粥',
    '飯',
    '麵',
    '沙拉',
    '宵夜',
    '甜點',
    '咖啡',
    '適合一人',
    '一個人',
    '安靜',
    '快速',
    '健康',
    '辣',
    '炸',
    '海鮮',
  ];
  for (const kw of positiveKeywords) {
    if (positiveText.includes(kw) && !excludeSet.has(kw)) {
      if (kw === '熱騰騰') includeSet.add('熱食');
      else if (kw === '一個人') includeSet.add('適合一人');
      else includeSet.add(kw);
    }
  }

  // Generic dish extraction (e.g. "我想吃鐵板燒", "想吃臭豆腐", "來碗牛肉麵")
  const genericWantMatches = positiveText.matchAll(
    /(?:我想吃|想吃|我要吃|想喝|來份|來碗|來點|吃點|幫我找)([^\s，,、。；;！？?!]{1,6})/g
  );
  const stopWords = new Set(['什麼', '甚麼', '東西', '午餐', '晚餐', '早餐', '飯', '菜', '吃的', '好料', '點什麼', '太貴', '太油', '便宜', '平價', '清淡', '清爽', '熱騰騰', '附近', '現在']);
  for (const m of genericWantMatches) {
    const rawDish = m[1]
      .replace(/(?:的|了|喔|哦|啊|啦|吧|呢|嗎|一點|一些|之類)+$/g, '')
      .trim();
    if (
      rawDish &&
      rawDish.length >= 2 &&
      !stopWords.has(rawDish) &&
      !excludeSet.has(rawDish) &&
      !/\d|元|塊|星|分|公里|公尺|分鐘|外帶|內用|有開|營業/.test(rawDish)
    ) {
      includeSet.add(rawDish);
    }
  }

  // Avoid keeping redundant keyword if cuisine already represents it better, keep concise
  if (includeSet.has('湯品') && includeSet.has('湯')) {
    includeSet.delete('湯');
  }

  const normalized = normalizeFilterSchema(
    {
      maxDistanceMeters: maxDistanceMeters ?? EMPTY_FILTERS.maxDistanceMeters,
      maxBudget,
      priceLevel,
      cuisines: Array.from(cuisines),
      includeKeywords: Array.from(includeSet).slice(0, 6),
      excludeKeywords: Array.from(excludeSet).slice(0, 6),
      openNow,
      minRating,
      diningMode,
      dietary,
    },
    EMPTY_FILTERS.maxDistanceMeters
  );

  normalized.summary = buildRuleSummary(normalized);
  return normalized;
}

function extractJsonText(rawText) {
  if (!rawText) return '';
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = rawText.indexOf('{');
  const lastBrace = rawText.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return rawText.slice(firstBrace, lastBrace + 1);
  }
  return rawText.trim();
}

export async function parseWithGemini(text, apiKey, model = 'gemini-2.5-flash') {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    system_instruction: {
      parts: [{ text: GEMINI_SYSTEM_PROMPT }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: `使用者需求：「${text}」` }],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      let errDetail = `HTTP ${res.status}`;
      try {
        const errBody = await res.json();
        if (errBody?.error?.message) errDetail = errBody.error.message;
      } catch {
        // ignore JSON parse failure
      }
      throw new Error(errDetail);
    }

    const data = await res.json();
    const textPart =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('') || '';

    if (!textPart) {
      throw new Error('Gemini 回傳內容為空');
    }

    const jsonStr = extractJsonText(textPart);
    const parsedObj = JSON.parse(jsonStr);
    const filters = normalizeFilterSchema(parsedObj, EMPTY_FILTERS.maxDistanceMeters);
    if (!filters.summary) {
      filters.summary = buildRuleSummary(filters);
    }

    return {
      filters,
      rawResponse: parsedObj,
      modelUsed: model,
    };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

export async function parseUserQuery(text, { apiKey = '', model = 'gemini-2.5-flash' } = {}) {
  const trimmed = (text || '').trim();
  const cleanKey = (apiKey || '').trim();

  if (cleanKey && trimmed) {
    try {
      const result = await parseWithGemini(trimmed, cleanKey, model);
      return {
        filters: result.filters,
        mode: 'gemini',
        modelUsed: result.modelUsed,
        rawResponse: result.rawResponse,
        warning: null,
        promptUsed: GEMINI_SYSTEM_PROMPT,
      };
    } catch (err) {
      const fallbackFilters = parseWithRules(trimmed);
      return {
        filters: fallbackFilters,
        mode: 'rule',
        modelUsed: 'rule-based-fallback',
        rawResponse: fallbackFilters,
        warning: `Gemini API 呼叫失敗（${err.message}），已自動切換為「規則式降級模式」，不影響你繼續篩選。`,
        promptUsed: GEMINI_SYSTEM_PROMPT,
      };
    }
  }

  const ruleFilters = parseWithRules(trimmed);
  return {
    filters: ruleFilters,
    mode: 'rule',
    modelUsed: 'rule-based-fallback',
    rawResponse: ruleFilters,
    warning: null,
    promptUsed: GEMINI_SYSTEM_PROMPT,
  };
}
