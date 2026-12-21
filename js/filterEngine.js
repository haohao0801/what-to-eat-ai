import { CUISINE_BY_ID, PRICE_LEVELS } from './constants.js';
import { formatDistance } from './location.js';

function keywordMatchesRestaurant(keyword, restaurant) {
  const kw = keyword.toLowerCase();
  const text = restaurant.searchText || '';
  if (kw === '清爽' || kw === '清淡') {
    return /清爽|清淡|蔬食|沙拉|輕食|清燉|魚湯|粥|日式|烏龍|河粉/.test(text);
  }
  if (kw === '不辣') {
    return restaurant.tags?.includes('不辣') || !/麻辣|辣/.test(restaurant.name);
  }
  if (kw === '熱食' || kw === '熱騰騰') {
    return /熱食|湯|鍋|麵|粥|飯|便當|熱/.test(text);
  }
  if (kw === '湯' || kw === '湯品') {
    return /湯|鍋|拉麵|烏龍|河粉|粥|味噌/.test(text);
  }
  return text.includes(kw);
}

/**
 * 依據結構化條件過濾店家，同時遵守「資料誠實原則」：
 * - Real OSM 資料若缺少星等 / 價位 / 營業時間，預設不會默默將店家隱藏，
 *   而是在卡片明確標示「未提供 / 未知」，並依已驗證條件計算「需求匹配度 %」。
 * - 若使用者開啟 strictMode（僅顯示明確符合），缺欄位的店家才会被排除。
 */
export function filterAndScoreRestaurants(restaurants, filters, { strictMode = false } = {}) {
  const results = [];

  for (const r of restaurants) {
    const matchedReasons = [];
    const missingNotes = [];
    let hardRejected = false;
    let earnedScore = 0;
    let maxScore = 0;

    // 1. Distance (always available & hard filter)
    if (filters.maxDistanceMeters) {
      maxScore += 20;
      if (r.distanceMeters > filters.maxDistanceMeters) {
        hardRejected = true;
      } else {
        const proximityRatio = 1 - r.distanceMeters / (filters.maxDistanceMeters * 1.15);
        earnedScore += Math.max(10, Math.round(20 * Math.max(0.5, proximityRatio)));
        matchedReasons.push(`距離 ${formatDistance(r.distanceMeters)}`);
      }
    }
    if (hardRejected) continue;

    // 2. Open Now
    if (filters.openNow) {
      maxScore += 18;
      if (r.openStatus.state === 'open') {
        earnedScore += 18;
        matchedReasons.push('目前營業中');
      } else if (r.openStatus.state === 'closed') {
        hardRejected = true;
      } else {
        if (strictMode) hardRejected = true;
        else {
          earnedScore += 6;
          missingNotes.push('營業時間未知');
        }
      }
    }
    if (hardRejected) continue;

    // 3. Budget / Price Level
    const targetMaxPrice =
      filters.maxBudget ||
      (filters.priceLevel && PRICE_LEVELS[filters.priceLevel]
        ? PRICE_LEVELS[filters.priceLevel].max
        : null);

    if (targetMaxPrice) {
      maxScore += 18;
      if (typeof r.avgPrice === 'number') {
        if (filters.priceLevel === 'upscale' && !filters.maxBudget) {
          if (r.avgPrice >= 300) {
            earnedScore += 18;
            matchedReasons.push(`均消約 $${r.avgPrice}`);
          } else {
            hardRejected = true;
          }
        } else if (r.avgPrice <= targetMaxPrice) {
          earnedScore += 18;
          matchedReasons.push(`均消約 $${r.avgPrice}`);
        } else {
          hardRejected = true;
        }
      } else {
        if (strictMode) hardRejected = true;
        else {
          earnedScore += 5;
          missingNotes.push('未提供價位');
        }
      }
    }
    if (hardRejected) continue;

    // 4. Rating threshold
    if (filters.minRating) {
      maxScore += 14;
      if (typeof r.rating === 'number') {
        if (r.rating >= filters.minRating) {
          earnedScore += 14;
          matchedReasons.push(`評分 ${r.rating.toFixed(1)}★`);
        } else {
          hardRejected = true;
        }
      } else {
        if (strictMode) hardRejected = true;
        else {
          earnedScore += 4;
          missingNotes.push('OSM 無星等評分');
        }
      }
    }
    if (hardRejected) continue;

    // 5. Dietary (Vegetarian)
    if (filters.dietary?.includes('vegetarian')) {
      maxScore += 20;
      if (r.vegetarian === 'only' || r.vegetarian === 'yes' || r.cuisines.includes('vegetarian')) {
        earnedScore += 20;
        matchedReasons.push(r.vegetarian === 'only' ? '純蔬食/素食' : '素食友善');
      } else if (r.vegetarian === 'no') {
        hardRejected = true;
      } else {
        if (strictMode) hardRejected = true;
        else {
          earnedScore += 4;
          missingNotes.push('未標註素食');
        }
      }
    }
    if (hardRejected) continue;

    // 6. Dining Mode (dine_in / takeaway)
    if (filters.diningMode === 'takeaway') {
      maxScore += 12;
      if (r.takeaway === 'yes') {
        earnedScore += 12;
        matchedReasons.push('可外帶');
      } else if (r.takeaway === 'no') {
        hardRejected = true;
      } else {
        if (strictMode) hardRejected = true;
        else {
          earnedScore += 4;
          missingNotes.push('未標註外帶');
        }
      }
    } else if (filters.diningMode === 'dine_in') {
      maxScore += 12;
      if (r.dineIn === 'yes') {
        earnedScore += 12;
        matchedReasons.push('可內用');
      } else if (r.dineIn === 'no') {
        hardRejected = true;
      } else {
        if (strictMode) hardRejected = true;
        else {
          earnedScore += 4;
          missingNotes.push('未標註內用');
        }
      }
    }
    if (hardRejected) continue;

    // 7. Cuisines (OR within selected cuisines)
    if (filters.cuisines?.length > 0) {
      maxScore += 22;
      const matchedCuisineIds = filters.cuisines.filter((cid) => r.cuisines.includes(cid));
      if (matchedCuisineIds.length > 0) {
        earnedScore += 22;
        const labels = matchedCuisineIds.map((id) => CUISINE_BY_ID[id]?.label || id);
        matchedReasons.push(`符合「${labels.join('／')}」`);
      } else if (r.isDemo || strictMode) {
        hardRejected = true;
      } else {
        // Real OSM shops often lack cuisine tags; keep visible only when not strict if name doesn't conflict?
        // Actually users expect cuisine filter to actually filter! So hide non-matching cuisines.
        hardRejected = true;
      }
    }
    if (hardRejected) continue;

    // 8. Exclude keywords (strictly exclude only when clearly present; note "不辣" shouldn't trigger exclude "辣")
    if (filters.excludeKeywords?.length > 0) {
      let excludedHit = null;
      for (const ex of filters.excludeKeywords) {
        const kw = ex.toLowerCase();
        // If restaurant explicitly has tag `不${kw}` AND doesn't exclusively serve `${kw}`
        const hasNegatedSafeTag = r.tags?.includes(`不${ex}`) && !r.name.includes(ex);
        if (hasNegatedSafeTag) continue;

        if (r.searchText && r.searchText.includes(kw)) {
          // For demo restaurants with tags containing both "辣" and "不辣", treat as customizable!
          if (kw === '辣' && r.tags?.includes('不辣')) continue;
          excludedHit = ex;
          break;
        }
      }
      if (excludedHit) {
        continue;
      }
      matchedReasons.push(`避開「${filters.excludeKeywords.join('、')}」`);
    }

    // 9. Include keywords (boosts score; in demo mode filters if 0 matched and strictMode)
    if (filters.includeKeywords?.length > 0) {
      maxScore += 18;
      const hits = filters.includeKeywords.filter((kw) => keywordMatchesRestaurant(kw, r));
      if (hits.length > 0) {
        earnedScore += Math.round((hits.length / filters.includeKeywords.length) * 18);
        matchedReasons.push(`符合「${hits.join('、')}」`);
      } else if (strictMode) {
        continue;
      } else if (r.isDemo) {
        // Keep soft score lower for demo items so better matches always float to top
        earnedScore += 2;
      } else {
        missingNotes.push('OSM 缺少風味標籤');
        earnedScore += 3;
      }
    }

    const matchScore =
      maxScore > 0 ? Math.min(100, Math.max(35, Math.round((earnedScore / maxScore) * 100))) : 80;

    results.push({
      ...r,
      matchScore,
      matchedReasons: matchedReasons.slice(0, 4),
      missingNotes: missingNotes.slice(0, 2),
    });
  }

  return results.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if ((b.rating ?? 0) !== (a.rating ?? 0)) return (b.rating ?? 0) - (a.rating ?? 0);
    return a.distanceMeters - b.distanceMeters;
  });
}
