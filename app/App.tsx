// 美食輪盤 App 主畫面
// 畫面結構：全螢幕地圖 → 上方搜尋列與篩選 chips → 下方面板（轉盤 / 抽中的店家卡片）
// 資料流程：定位 → 呼叫後端 /search（後端查 Google 並算權重）→ 轉盤依權重抽一家 → 導航或記錄
import { MaterialIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  API_URL, Context, DEFAULT_FILTERS, EatLog, Excluded, FOOD_TYPES, Filters, Restaurant, formatDistance, formatPrice,
  loadExcluded, loadLog, saveExcluded, saveLog,
} from './src/config';
import Confetti from './src/Confetti';
import FilterSheet, { Chip } from './src/FilterSheet';
import Wheel from './src/Wheel';

// App 進入點：SafeAreaProvider 讓畫面避開瀏海與底部手勢列
export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

function Main() {
  // ---------- 畫面狀態 ----------
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const map = useRef<MapView>(null);
  // coords：使用者目前位置；filters：篩選條件；excluded：不想吃清單；log：飲食紀錄
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [excluded, setExcluded] = useState<Excluded[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  // results：搜尋到的餐廳（null = 還沒搜尋）；winner：抽中的店；context：後端回傳的天氣與時段
  const [results, setResults] = useState<Restaurant[] | null>(null);
  const [winner, setWinner] = useState<Restaurant | null>(null);
  const [log, setLog] = useState<EatLog>([]);
  const [context, setContext] = useState<Context | null>(null);
  const [showWhy, setShowWhy] = useState(false);

  // App 一打開：讀出手機裡存的排除清單和飲食紀錄，並定位
  useEffect(() => {
    loadExcluded().then(setExcluded);
    loadLog().then(setLog);
    locate();
  }, []);

  // 依搜尋距離縮放地圖，讓整個範圍圈剛好入鏡；下方面板打開時把圈往上移
  function fitCircle(center: { latitude: number; longitude: number }, radius: number, panelOpen: boolean) {
    const d = (radius / 111000) * 2.6;
    map.current?.animateToRegion({
      ...center,
      latitude: center.latitude - (panelOpen ? d * 0.25 : 0),
      latitudeDelta: d,
      longitudeDelta: d,
    });
  }

  // 取得定位權限與目前位置；沒給權限就提示使用者到設定開啟
  async function locate() {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('需要定位權限', '請到手機設定開啟定位，才能搜尋附近餐廳。');
      return;
    }
    const { coords: c } = await Location.getCurrentPositionAsync({});
    const here = { latitude: c.latitude, longitude: c.longitude };
    setCoords(here);
    fitCircle(here, filters.radius, false);
  }

  // 把位置、篩選條件、心情快問、飲食紀錄送到後端；後端回傳符合條件的餐廳（含權重）和天氣
  // history 參數：剛按「就吃這個」時要用最新紀錄重查，不能等 React 更新 state
  async function search(history = log) {
    if (!coords) return locate();
    setLoading(true);
    setWinner(null);
    try {
      const res = await fetch(`${API_URL}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: coords.latitude,
          lng: coords.longitude,
          radius: filters.radius,
          food_types: filters.foodTypes,
          price_levels: filters.priceLevels,
          open_now: filters.openNow,
          min_rating: filters.minRating,
          min_reviews: filters.minReviews,
          dine_mode: filters.dineMode,
          exclude_ids: excluded.map((e) => e.id),
          scene: filters.scene,
          mood: filters.mood,
          history: history.slice(-100),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        Alert.alert('搜尋失敗', typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail));
        return;
      }
      setResults(data.restaurants);
      setContext(data.context);
      fitCircle(coords, filters.radius, true);
    } catch (e) {
      Alert.alert('連不到伺服器', `${(e as Error).message}\n\n請確認網路，或稍等 30 秒讓後端 ${API_URL} 醒來再試。`);
    } finally {
      setLoading(false);
    }
  }

  // 不想吃：把店加進排除清單（存在手機），並從目前轉盤移除
  async function exclude(r: Restaurant, until: number | null) {
    const next = [...excluded.filter((e) => e.id !== r.id), { id: r.id, name: r.name, until }];
    setExcluded(next);
    await saveExcluded(next);
    setResults(results?.filter((x) => x.id !== r.id) ?? []);
    setWinner(null);
  }

  // 就吃這個：記到飲食紀錄，重新算權重（同一家店近幾天格子會變小）
  async function eat(r: Restaurant) {
    const next: EatLog = [...log, [r.id, new Date().toISOString()] as [string, string]].slice(-100);
    setLog(next);
    await saveLog(next);
    await search(next);
  }

  // 從排除清單移除（篩選頁裡按「移除」）
  async function removeExcluded(id: string) {
    const next = excluded.filter((e) => e.id !== id);
    setExcluded(next);
    await saveExcluded(next);
  }

  // 轉盤停下後：記住抽中的店，地圖移到那家店
  function onWinner(r: Restaurant) {
    setWinner(r);
    map.current?.animateToRegion({ latitude: r.lat - 0.002, longitude: r.lng, latitudeDelta: 0.008, longitudeDelta: 0.008 });
  }

  const filterCount =
    filters.foodTypes.length + filters.priceLevels.length + (filters.openNow ? 1 : 0) +
    (filters.minRating ? 1 : 0) + (filters.minReviews ? 1 : 0) + (filters.dineMode !== 'any' ? 1 : 0) +
    Object.values(filters.mood).filter((a) => a !== '隨便').length + (filters.scene !== 'real' ? 1 : 0);
  const total = results?.reduce((a, r) => a + r.weight, 0) ?? 1;
  const typeLabel = filters.foodTypes.length
    ? FOOD_TYPES.filter((t) => filters.foodTypes.includes(t.id)).map((t) => t.label).join('、')
    : '所有';

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        showsUserLocation
        showsMyLocationButton={false}
        initialRegion={{ latitude: 25.0478, longitude: 121.517, latitudeDelta: 0.05, longitudeDelta: 0.05 }}
      >
        {coords && (
          <Circle center={coords} radius={filters.radius} strokeColor="#1A73E8" fillColor="rgba(26,115,232,0.08)" />
        )}
        {results?.map((r) => (
          <Marker
            key={r.id}
            coordinate={{ latitude: r.lat, longitude: r.lng }}
            title={r.name}
            description={`${r.rating ?? '-'}★ · ${formatPrice(r.price)} · ${formatDistance(r.distance)}`}
            pinColor={winner?.id === r.id ? '#EA4335' : '#1A73E8'}
          />
        ))}
      </MapView>

      {/* 上方：Google Maps 風格搜尋列 + 篩選 chips */}
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Pressable style={styles.searchBar} onPress={() => setSheetOpen(true)} accessibilityRole="button">
          <MaterialIcons name="restaurant" size={22} color="#EA4335" />
          <Text style={styles.searchText} numberOfLines={1}>
            {formatDistance(filters.radius)}內的{typeLabel}餐廳
          </Text>
          <MaterialIcons name="tune" size={22} color="#5F6368" />
        </Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label={`篩選${filterCount ? `（${filterCount}）` : ''}`} selected={filterCount > 0} onPress={() => setSheetOpen(true)} />
          <Chip label="營業中" selected={filters.openNow} onPress={() => setFilters({ ...filters, openNow: !filters.openNow })} />
          <Chip label="4.0 ★ 以上" selected={filters.minRating === 4}
            onPress={() => setFilters({ ...filters, minRating: filters.minRating === 4 ? 0 : 4 })} />
          <Chip label={`距離 ${formatDistance(filters.radius)}`} selected={false} onPress={() => setSheetOpen(true)} />
          <Chip label="價位" selected={filters.priceLevels.length > 0} onPress={() => setSheetOpen(true)} />
          <Chip label="種類" selected={filters.foodTypes.length > 0} onPress={() => setSheetOpen(true)} />
        </ScrollView>
      </View>

      {/* 右下：回到我的位置 */}
      {!results && (
        <>
          <Pressable style={[styles.fab, { bottom: insets.bottom + 96 }]} onPress={locate} accessibilityLabel="回到我的位置">
            <MaterialIcons name="my-location" size={24} color="#1A73E8" />
          </Pressable>
          <Pressable style={[styles.searchBtn, { bottom: insets.bottom + 24 }]} onPress={() => search()} disabled={loading}
            accessibilityRole="button">
            {loading ? <ActivityIndicator color="#fff" /> : <MaterialIcons name="casino" size={22} color="#fff" />}
            <Text style={styles.searchBtnText}>{loading ? '搜尋中…' : '搜尋附近餐廳'}</Text>
          </Pressable>
        </>
      )}

      {/* 下方面板：輪盤 + 結果 */}
      {results && (
        <View style={[styles.panel, { maxHeight: height * 0.68, paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.panelHeader}>
            <Text style={styles.panelTitle}>找到 {results.length} 間餐廳</Text>
            <Pressable onPress={() => { setResults(null); setWinner(null); }} accessibilityLabel="關閉輪盤">
              <MaterialIcons name="close" size={24} color="#5F6368" />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ alignItems: 'center' }}>
            {results.length === 0 && (
              <Text style={styles.empty}>這個範圍內沒有符合條件的餐廳，試著放寬篩選或加大距離。</Text>
            )}
            {results.length > 0 && !winner && (
              <>
                {context && (
                  <Text style={styles.hint}>
                    {context.temp === null ? '天氣讀取失敗' : `${context.rain ? '🌧️ 下雨' : '無雨'}　${Math.round(context.temp)}°C`}
                    　{context.hour} 時{filters.scene !== 'real' ? '（模擬）' : ''}
                  </Text>
                )}
                <Wheel labels={results.map((r) => r.name)} weights={results.map((r) => r.weight)}
                  size={Math.min(width - 32, 340)} onResult={(i) => onWinner(results[i])} />
                <Pressable onPress={() => setShowWhy(!showWhy)} accessibilityRole="button" style={styles.again}>
                  <Text style={styles.outlineText}>為什麼格子大小不一樣？</Text>
                  <MaterialIcons name={showWhy ? 'expand-less' : 'expand-more'} size={18} color="#1A73E8" />
                </Pressable>
                {showWhy && (
                  <View style={styles.why}>
                    {results.filter((r) => r.why.length).length === 0 && (
                      <Text style={styles.hint}>目前沒有加權，每家機會一樣。可以在篩選裡回答心情快問。</Text>
                    )}
                    {[...results].filter((r) => r.why.length).sort((a, b) => b.weight - a.weight).map((r) => (
                      <Text key={r.id} style={styles.whyRow}>
                        <Text style={{ fontWeight: '600' }}>{r.name}</Text> {((r.weight / total) * 100).toFixed(1)}%　
                        {r.why.join('、')}
                      </Text>
                    ))}
                  </View>
                )}
              </>
            )}

            {/* 抽中後收起輪盤，只留像 Google Maps 店家資訊的卡片 */}
            {winner && (
              <View style={styles.card}>
                <Text style={styles.cardName}>🎉 {winner.name}</Text>
                <Text style={styles.cardMeta}>
                  {winner.rating ?? '-'} ★（{winner.reviews}）· {formatPrice(winner.price)} · {winner.category}
                </Text>
                <Text style={styles.cardMeta}>
                  {formatDistance(winner.distance)} ·{' '}
                  {winner.open_now === null ? '營業時間不明' : winner.open_now ? '營業中' : '休息中'}
                </Text>
                <Text style={styles.cardAddr} numberOfLines={2}>{winner.address}</Text>
                <View style={styles.cardActions}>
                  <Pressable style={styles.primary} onPress={() => Linking.openURL(winner.maps_url)} accessibilityRole="button">
                    <MaterialIcons name="directions" size={18} color="#fff" />
                    <Text style={styles.primaryText}>導航</Text>
                  </Pressable>
                  <Pressable style={styles.outline} onPress={() => eat(winner)} accessibilityRole="button">
                    <Text style={styles.outlineText}>就吃這個</Text>
                  </Pressable>
                  <Pressable style={styles.outline} onPress={() => exclude(winner, null)} accessibilityRole="button">
                    <Text style={styles.outlineText}>不想吃</Text>
                  </Pressable>
                </View>
                <Pressable style={styles.again} onPress={() => setWinner(null)} accessibilityRole="button">
                  <MaterialIcons name="refresh" size={18} color="#1A73E8" />
                  <Text style={styles.outlineText}>再轉一次</Text>
                </Pressable>
              </View>
            )}
          </ScrollView>
        </View>
      )}

      {winner && <Confetti />}

      {sheetOpen && <FilterSheet
        filters={filters}
        excluded={excluded}
        onApply={(f) => {
          setFilters(f);
          setSheetOpen(false);
          if (coords) fitCircle(coords, f.radius, !!results);
        }}
        onRemoveExcluded={removeExcluded}
        onClose={() => setSheetOpen(false)}
      />}
    </View>
  );
}

const shadow = {
  elevation: 4,
  shadowColor: '#000',
  shadowOpacity: 0.2,
  shadowRadius: 4,
  shadowOffset: { width: 0, height: 2 },
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  searchBar: {
    ...shadow, flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16,
    backgroundColor: '#fff', borderRadius: 28, paddingHorizontal: 18, height: 52,
  },
  searchText: { flex: 1, fontSize: 16, color: '#202124' },
  chips: { gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  fab: {
    ...shadow, position: 'absolute', right: 16, width: 52, height: 52, borderRadius: 26,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
  },
  searchBtn: {
    ...shadow, position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#1A73E8', borderRadius: 28, paddingHorizontal: 28, height: 56,
  },
  searchBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  panel: {
    ...shadow, position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff',
    borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 16, paddingTop: 12,
  },
  panelHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  panelTitle: { fontSize: 18, fontWeight: '600', color: '#202124' },
  empty: { color: '#70757A', textAlign: 'center', marginVertical: 32 },
  card: { alignSelf: 'stretch', marginTop: 4, padding: 16, borderRadius: 12, backgroundColor: '#F8F9FA' },
  cardName: { fontSize: 20, fontWeight: '700', color: '#202124' },
  cardMeta: { color: '#5F6368', marginTop: 4 },
  cardAddr: { color: '#70757A', marginTop: 4, fontSize: 13 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  primary: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#1A73E8',
    borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8,
  },
  primaryText: { color: '#fff', fontWeight: '600' },
  outline: { borderWidth: 1, borderColor: '#DADCE0', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  outlineText: { color: '#1A73E8', fontWeight: '600' },
  hint: { color: '#70757A', marginBottom: 4 },
  why: { alignSelf: 'stretch', paddingBottom: 8 },
  whyRow: { color: '#3C4043', paddingVertical: 4 },
  again: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 12, paddingVertical: 8 },
});
