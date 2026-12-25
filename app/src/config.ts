// 共用設定與型別：後端網址、篩選條件的預設值與選項、餐廳資料格式、存在手機裡的資料（AsyncStorage）
import AsyncStorage from '@react-native-async-storage/async-storage';

// 後端網址：打包時由 EAS 環境變數 EXPO_PUBLIC_API_URL 提供（Render 的網址）；本機開發預設連 localhost
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export type DineMode = 'any' | 'dineIn' | 'takeout' | 'delivery';
export type Scene = 'real' | 'rain_dinner' | 'hot_noon';
export type Mood = { rush: string; feel: string; budget: string };

// 使用者在篩選頁設定的條件，搜尋時會原樣送到後端
export type Filters = {
  radius: number;
  foodTypes: string[];
  priceLevels: number[];
  openNow: boolean;
  minRating: number;
  minReviews: number;
  dineMode: DineMode;
  scene: Scene;
  mood: Mood;
};

export const DEFAULT_FILTERS: Filters = {
  radius: 500,
  foodTypes: [],
  priceLevels: [],
  openNow: false,
  minRating: 0,
  minReviews: 0,
  dineMode: 'any',
  scene: 'real',
  mood: { rush: '隨便', feel: '隨便', budget: '隨便' },
};

// 後端回傳的一家餐廳（欄位對應 backend/main.py 的 simplify()）
export type Restaurant = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distance: number;
  rating: number | null;
  reviews: number;
  price: number | null;
  open_now: boolean | null;
  category: string;
  maps_url: string;
  cuisine: string;
  weight: number; // 權重越大，轉盤格子越大
  why: string[]; // 權重的原因，例如「下雨想喝熱湯」
};

// 這次搜尋用到的情境：氣溫（讀不到是 null）、是否下雨、幾點
export type Context = { temp: number | null; rain: boolean; hour: number };

// Google Places 的餐廳類型（Table A）
export const FOOD_TYPES = [
  { id: 'chinese_restaurant', label: '中式' },
  { id: 'japanese_restaurant', label: '日式' },
  { id: 'korean_restaurant', label: '韓式' },
  { id: 'thai_restaurant', label: '泰式' },
  { id: 'vietnamese_restaurant', label: '越式' },
  { id: 'italian_restaurant', label: '義式' },
  { id: 'american_restaurant', label: '美式' },
  { id: 'ramen_restaurant', label: '拉麵' },
  { id: 'yakiniku_restaurant', label: '燒肉' },
  { id: 'fast_food_restaurant', label: '速食' },
  { id: 'brunch_restaurant', label: '早午餐' },
  { id: 'cafe', label: '咖啡廳' },
  { id: 'vegetarian_restaurant', label: '素食' },
];

// 篩選頁的選項
export const RADIUS_OPTIONS = [200, 500, 1000, 2000, 3000];
export const RATING_OPTIONS = [0, 3.5, 4, 4.5];
export const REVIEW_OPTIONS = [0, 10, 50, 100, 500];
export const DINE_OPTIONS: { id: DineMode; label: string }[] = [
  { id: 'any', label: '不限' },
  { id: 'dineIn', label: '內用' },
  { id: 'takeout', label: '外帶' },
  { id: 'delivery', label: '外送' },
];

// 情境模擬與心情快問（規則在後端 weights.py）
export const SCENES: { id: Scene; label: string }[] = [
  { id: 'real', label: '實際情況' },
  { id: 'rain_dinner', label: '模擬：雨天晚餐' },
  { id: 'hot_noon', label: '模擬：炎熱中午' },
];
export const MOOD_QUESTIONS: { id: keyof Mood; label: string; options: string[] }[] = [
  { id: 'rush', label: '⏱️ 趕時間嗎？', options: ['隨便', '很趕', '不趕'] },
  { id: 'feel', label: '🌡️ 想吃什麼感覺？', options: ['隨便', '熱呼呼', '清爽'] },
  { id: 'budget', label: '💰 想省錢嗎？', options: ['隨便', '省一點', '吃好點'] },
];

// 顯示用：500 → 「500 公尺」、1500 → 「1.5 公里」；價位 2 → 「$$」
export const formatDistance = (m: number) => (m < 1000 ? `${m} 公尺` : `${(m / 1000).toFixed(1)} 公里`);
export const formatPrice = (p: number | null) => (p ? '$'.repeat(p) : '價位不明');

// ⑤ 排除清單：until = null 表示永久排除，否則到期後自動解除（「這週吃過」= 7 天）
export type Excluded = { id: string; name: string; until: number | null };
const KEY = 'excluded';

export async function loadExcluded(): Promise<Excluded[]> {
  const list: Excluded[] = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
  return list.filter((e) => e.until === null || e.until > Date.now());
}

export async function saveExcluded(list: Excluded[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

// 飲食紀錄：[place id, ISO 時間]，後端用來做防吃膩（今天/昨天吃過 30%、2~3 天前 60%）
export type EatLog = [string, string][];

export async function loadLog(): Promise<EatLog> {
  return JSON.parse((await AsyncStorage.getItem('eatLog')) ?? '[]');
}

export async function saveLog(log: EatLog) {
  await AsyncStorage.setItem('eatLog', JSON.stringify(log));
}
