import AsyncStorage from '@react-native-async-storage/async-storage';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export type DineMode = 'any' | 'dineIn' | 'takeout' | 'delivery';

export type Filters = {
  radius: number;
  foodTypes: string[];
  priceLevels: number[];
  openNow: boolean;
  minRating: number;
  minReviews: number;
  dineMode: DineMode;
};

export const DEFAULT_FILTERS: Filters = {
  radius: 500,
  foodTypes: [],
  priceLevels: [],
  openNow: false,
  minRating: 0,
  minReviews: 0,
  dineMode: 'any',
};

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
};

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

export const RADIUS_OPTIONS = [200, 500, 1000, 2000, 3000];
export const RATING_OPTIONS = [0, 3.5, 4, 4.5];
export const REVIEW_OPTIONS = [0, 10, 50, 100, 500];
export const DINE_OPTIONS: { id: DineMode; label: string }[] = [
  { id: 'any', label: '不限' },
  { id: 'dineIn', label: '內用' },
  { id: 'takeout', label: '外帶' },
  { id: 'delivery', label: '外送' },
];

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
