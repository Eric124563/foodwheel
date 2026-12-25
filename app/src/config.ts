// 共用設定：後端網址、篩選條件的格式與選項、餐廳資料格式、手機存檔
import AsyncStorage from '@react-native-async-storage/async-storage';

// 後端網址：打包時由 EAS 環境變數提供（Render 的網址）；本機開發預設連 localhost
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

// 篩選條件。欄位名稱和後端 SearchRequest 一模一樣，搜尋時整包直接送出
export type Filters = {
  radius: number; // 搜尋範圍（公尺）
  food_types: string[]; // Google 餐廳類型；空 = 全部
  price_levels: number[]; // 1~4（$ ~ $$$$）；空 = 不限
  open_now: boolean;
  min_rating: number;
  min_reviews: number;
  dine_mode: string; // any / dineIn / takeout / delivery
  scene: string; // real = 實際天氣；rain_dinner、hot_noon = 模擬
  mood: Record<string, string>; // 心情快問的答案，例如 { rush: '很趕' }
};

export const DEFAULT_FILTERS: Filters = {
  radius: 500, food_types: [], price_levels: [], open_now: false, min_rating: 0, min_reviews: 0,
  dine_mode: 'any', scene: 'real', mood: { rush: '隨便', feel: '隨便', budget: '隨便' },
};

// 後端回傳的一家餐廳（欄位對應 backend/main.py 的 simplify()）
export type Restaurant = {
  id: string; name: string; address: string; lat: number; lng: number; distance: number;
  rating: number | null; reviews: number; price: number | null; open_now: boolean | null;
  category: string; maps_url: string;
  weight: number; // 權重：越大，轉盤格子越大
  why: string[]; // 權重的原因，例如「下雨想喝熱湯」
};

// 這次搜尋用到的情境：氣溫（讀不到是 null）、是否下雨、幾點
export type Context = { temp: number | null; rain: boolean; hour: number };

// 篩選頁的選項：[值, 顯示文字]
type Options<T> = [T, string][];
export const FOOD_TYPES: Options<string> = [
  ['chinese_restaurant', '中式'], ['japanese_restaurant', '日式'], ['korean_restaurant', '韓式'],
  ['thai_restaurant', '泰式'], ['vietnamese_restaurant', '越式'], ['italian_restaurant', '義式'],
  ['american_restaurant', '美式'], ['ramen_restaurant', '拉麵'], ['yakiniku_restaurant', '燒肉'],
  ['fast_food_restaurant', '速食'], ['brunch_restaurant', '早午餐'], ['cafe', '咖啡廳'],
  ['vegetarian_restaurant', '素食'],
];
export const RADIUS_OPTIONS: Options<number> = [200, 500, 1000, 2000, 3000].map((m) => [m, formatDistance(m)]);
export const RATING_OPTIONS: Options<number> = [[0, '不限'], [3.5, '3.5 ★ 以上'], [4, '4.0 ★ 以上'], [4.5, '4.5 ★ 以上']];
export const REVIEW_OPTIONS: Options<number> = [[0, '不限'], [10, '10 則以上'], [50, '50 則以上'], [100, '100 則以上'], [500, '500 則以上']];
export const DINE_OPTIONS: Options<string> = [['any', '不限'], ['dineIn', '內用'], ['takeout', '外帶'], ['delivery', '外送']];
export const SCENES: Options<string> = [['real', '實際情況'], ['rain_dinner', '模擬：雨天晚餐'], ['hot_noon', '模擬：炎熱中午']];
// 心情快問（規則在後端 weights.py 的 MOOD）
export const MOOD_QUESTIONS = [
  { id: 'rush', label: '⏱️ 趕時間嗎？', options: ['隨便', '很趕', '不趕'] },
  { id: 'feel', label: '🌡️ 想吃什麼感覺？', options: ['隨便', '熱呼呼', '清爽'] },
  { id: 'budget', label: '💰 想省錢嗎？', options: ['隨便', '省一點', '吃好點'] },
];

// 顯示用：500 → 「500 公尺」、1500 → 「1.5 公里」；價位 2 → 「$$」
export function formatDistance(m: number) {
  return m < 1000 ? `${m} 公尺` : `${(m / 1000).toFixed(1)} 公里`;
}
export const formatPrice = (p: number | null) => (p ? '$'.repeat(p) : '價位不明');

// 手機存檔（AsyncStorage）：不想吃清單 'excluded'、飲食紀錄 'eatLog'
export type Excluded = { id: string; name: string };
export type EatLog = [string, string][]; // [餐廳 id, 吃的時間]，後端用來做防吃膩

export async function load<T>(key: string, fallback: T): Promise<T> {
  return JSON.parse((await AsyncStorage.getItem(key)) ?? 'null') ?? fallback;
}
export const save = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));
