export const APP_TITLE = '今天一天夠累了，就讓我來幫你想要吃什麼吧';
export const APP_SHORT_TITLE = '今天吃什麼 AI';

// Only used as initial map viewport before the user grants GPS or clicks on the map
export const DEFAULT_VIEW_CENTER = {
  lat: 25.0478,
  lng: 121.517,
  label: '台北車站（預設瀏覽視野）',
};

export const DISTANCE_PRESETS = [
  { value: 300, label: '300 公尺（約 4 分鐘）' },
  { value: 500, label: '500 公尺（約 6 分鐘）' },
  { value: 800, label: '800 公尺（約 10 分鐘）' },
  { value: 1200, label: '1.2 公里（約 15 分鐘）' },
  { value: 2000, label: '2 公里（約 25 分鐘）' },
  { value: 3000, label: '3 公里' },
];

export const PRICE_LEVELS = {
  budget: { label: '平價（$150 內）', short: '$', max: 150 },
  mid: { label: '中價（$150–$350）', short: '$$', max: 350 },
  upscale: { label: '聚餐（$350 以上）', short: '$$$', max: 9999 },
};

export const CUISINE_CATALOG = [
  {
    id: 'taiwanese',
    label: '台式 / 小吃',
    emoji: '🍱',
    osmMatches: ['taiwanese', 'bento', 'bubble_tea', 'street_food', 'local', 'asian'],
    nameHints: ['台式', '滷肉', '魯肉', '便當', '排骨', '雞肉飯', '米糕', '小吃', '碗粿', '蚵仔', '胡椒餅', '鵝肉', '鴨肉', '黑白切', '熱炒', '自助餐'],
  },
  {
    id: 'japanese',
    label: '日式',
    emoji: '🍣',
    osmMatches: ['japanese', 'sushi', 'ramen', 'udon', 'soba', 'donburi', 'izakaya', 'katsu', 'curry', 'takoyaki', 'tempura'],
    nameHints: ['日式', '壽司', '拉麵', '烏龍', '蕎麥', '丼', '居酒屋', '豬排', '咖哩', '定食', '章魚燒', '天婦羅', '串燒', '抹茶', '日本'],
  },
  {
    id: 'korean',
    label: '韓式',
    emoji: '🥘',
    osmMatches: ['korean', 'bibimbap', 'korean_bbq'],
    nameHints: ['韓式', '韓國', '石鍋', '拌飯', '泡菜', '韓屋', '韓風', '部隊鍋', '年糕', '炸雞', '歐巴'],
  },
  {
    id: 'chinese',
    label: '中式 / 港式',
    emoji: '🥟',
    osmMatches: ['chinese', 'cantonese', 'dim_sum', 'sichuan', 'dumpling', 'regional'],
    nameHints: ['中式', '港式', '茶餐廳', '燒臘', '點心', '餃子', '水餃', '鍋貼', '小籠包', '蒸餃', '川菜', '餛飩', '粥', '包子', '饅頭'],
  },
  {
    id: 'noodles',
    label: '麵食 / 湯麵',
    emoji: '🍜',
    osmMatches: ['noodle', 'noodles', 'ramen', 'udon', 'soba', 'pho'],
    nameHints: ['麵', '拉麵', '牛肉麵', '意麵', '陽春麵', '烏龍', '米線', '冬粉', '河粉', '乾麵', '麻醬麵', '切仔麵', '湯麵'],
  },
  {
    id: 'hotpot',
    label: '火鍋 / 滷味',
    emoji: '🍲',
    osmMatches: ['hotpot', 'hot_pot', 'fondue', 'shabu'],
    nameHints: ['火鍋', '鍋物', '小火鍋', '涮涮鍋', '麻辣鍋', '石頭鍋', '滷味', '臭臭鍋', '個人鍋', '砂鍋', '薑母鴨', '羊肉爐'],
  },
  {
    id: 'bbq',
    label: '燒烤 / 炸物',
    emoji: '🍢',
    osmMatches: ['barbecue', 'bbq', 'fried_chicken', 'kebab', 'grill', 'wings'],
    nameHints: ['燒烤', '烤肉', '串燒', '鹹酥雞', '鹽酥雞', '雞排', '炸物', '炸雞', '炭烤', '燒肉', '滷炸', '鐵板燒'],
  },
  {
    id: 'italian',
    label: '義式',
    emoji: '🍝',
    osmMatches: ['italian', 'pizza', 'pasta'],
    nameHints: ['義式', '義大利', '披薩', '比薩', 'pizza', 'pasta', '燉飯', '義麵'],
  },
  {
    id: 'western',
    label: '西式 / 漢堡',
    emoji: '🍔',
    osmMatches: ['burger', 'american', 'steak_house', 'western', 'french', 'mexican', 'sandwich', 'breakfast'],
    nameHints: ['漢堡', 'burger', '牛排', '美式', '排餐', '炸薯', '三明治', '潛艇堡', '沙拉', '西餐', '餐酒館', '早安', '吐司', '法式'],
  },
  {
    id: 'southeast_asian',
    label: '東南亞 / 泰越',
    emoji: '🍛',
    osmMatches: ['thai', 'vietnamese', 'malaysian', 'indonesian', 'indian', 'singaporean', 'pho', 'curry'],
    nameHints: ['泰式', '越南', '越式', '河粉', '東南亞', '馬來', '南洋', '印度', '咖哩', '打拋', '椒麻雞', '海南雞', '叻沙'],
  },
  {
    id: 'brunch',
    label: '早午餐 / 輕食',
    emoji: '🥐',
    osmMatches: ['brunch', 'breakfast', 'bakery', 'sandwich', 'bagel'],
    nameHints: ['早午餐', '早餐', 'brunch', '貝果', '吐司', '蛋餅', '美而美', '輕食', '烘焙', '可頌', '司康', '三明治', '沙拉'],
  },
  {
    id: 'cafe',
    label: '咖啡廳 / 甜點',
    emoji: '☕',
    osmMatches: ['coffee_shop', 'coffee', 'cafe', 'cake', 'dessert', 'ice_cream', 'pastry', 'bakery', 'donut', 'waffle'],
    nameHints: ['咖啡', 'cafe', 'coffee', '甜點', '蛋糕', '豆花', '冰店', '雪花冰', '刨冰', '冰淇淋', '仙草', '甜湯', '鬆餅', '塔', '可麗餅', '泡芙'],
  },
  {
    id: 'drinks',
    label: '飲品 / 手搖',
    emoji: '🧋',
    osmMatches: ['bubble_tea', 'tea', 'juice', 'smoothie', 'beverage'],
    nameHints: ['手搖', '茶飲', '奶茶', '珍珠', '果汁', '飲料', '五十嵐', '50嵐', '清心', '迷客夏', '麻古', '可不可', '得正', '龜記', 'tea'],
  },
  {
    id: 'vegetarian',
    label: '素食 / 蔬食',
    emoji: '🥗',
    osmMatches: ['vegetarian', 'vegan', 'salad'],
    nameHints: ['素食', '蔬食', '素', '全素', '蛋奶素', '健康餐', '水煮', '低卡', '沙拉', '輕食', 'vegan', 'veggie'],
  },
];

export const CUISINE_BY_ID = Object.fromEntries(
  CUISINE_CATALOG.map((item) => [item.id, item])
);

export const QUICK_PROMPTS = [
  '200元內、走路10分鐘、不要辣',
  '現在有開、清爽不油膩的日式或湯品',
  '想吃熱騰騰的火鍋或麵食，可以內用',
  '預算150以內可外帶的台式小吃',
  '素食友善、評分4星以上、1公里內',
  '下班好累不想吃太貴、走路5分鐘內',
];

export const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash（推薦・快速精準）' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash（備用）' },
  { id: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash（穩定相容）' },
];

export const EMPTY_FILTERS = {
  maxDistanceMeters: 1000,
  maxBudget: null,
  priceLevel: null,
  cuisines: [],
  includeKeywords: [],
  excludeKeywords: [],
  openNow: false,
  minRating: null,
  diningMode: null, // 'dine_in' | 'takeaway' | 'either' | null
  dietary: [], // ['vegetarian']
  summary: '',
};

export const STORAGE_KEYS = {
  geminiApiKey: 'what_to_eat_gemini_api_key',
  geminiModel: 'what_to_eat_gemini_model',
  dataSource: 'what_to_eat_data_source',
  strictFilter: 'what_to_eat_strict_filter',
};

export const GEMINI_SYSTEM_PROMPT = `你是一位貼心且精準的台灣「今天吃什麼」飲食條件解析助手。
你的唯一任務是：把使用者用繁體中文輸入的口語用餐需求，轉換成嚴格符合以下 JSON Schema 的結構化篩選條件。

請務必只回傳合法 JSON 物件，不要加任何多餘說明文字或 Markdown 程式碼區塊：
{
  "maxDistanceMeters": number | null,      // 距離上限（公尺）。規則：走路 1 分鐘約 80 公尺（如 10 分鐘 = 800）；未提到時為 null
  "maxBudget": number | null,              // 單人預算上限（新台幣整數，如 200）；未提到時為 null
  "priceLevel": "budget" | "mid" | "upscale" | null, // 平價/省錢/便宜→budget；中價→mid；聚餐/大餐/高級→upscale
  "cuisines": string[],                    // 只能從以下標準 ID 選擇：taiwanese, japanese, korean, chinese, noodles, hotpot, bbq, italian, western, southeast_asian, brunch, cafe, drinks, vegetarian
  "includeKeywords": string[],             // 使用者明确想要的口味/餐點關鍵字（簡短 1-3 字詞，如 ["清爽", "湯", "便當", "熱食", "不油"]）
  "excludeKeywords": string[],             // 使用者明確排斥的詞（如 ["辣", "麵", "炸", "油", "牛", "海鮮"]；注意「不要辣」放 "辣"，「不想吃麵」放 "麵"）
  "openNow": boolean,                      // 若提到「現在有開 / 營業中 / 馬上吃 / 宵夜」設為 true，否則 false
  "minRating": number | null,              // 若提到星等門檻如「4星以上」設為 4.0，高評價設為 4.2，未提到為 null
  "diningMode": "dine_in" | "takeaway" | "either" | null, // 內用→dine_in，外帶/帶著走/打包→takeaway，未提到→null
  "dietary": string[],                     // 若提到素食/蔬食/蛋奶素/全素，放入 "vegetarian"
  "summary": string                        // 用溫暖簡短的繁體中文（15-38字）重述你理解的條件，像是貼心幫累了一天的使用者整理需求
}

判斷原則：
1. 若使用者同時提到「平價」且給明確數字（如「200元內」），同時填入 maxBudget: 200 與 priceLevel: "budget"。
2. 若使用者說「不要吃辣」，excludeKeywords 應放 "辣"，不要放 "不要辣"。
3. 若使用者說「清爽不油膩」，includeKeywords 可放 ["清爽"]，excludeKeywords 可放 ["炸", "油"]。
4. 絕不捏造使用者沒說的條件，沒提到的數字欄位一律回傳 null、陣列回傳 []。`;
