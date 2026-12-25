// 篩選條件頁（從下方滑出）：距離、價位、種類、營業中、星等、評論數、用餐方式、心情快問、情境、排除清單
// 在這裡改的條件要按「套用」才會生效；按背景或返回鍵就是取消
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import {
  DEFAULT_FILTERS, DINE_OPTIONS, Excluded, FOOD_TYPES, Filters, MOOD_QUESTIONS, RADIUS_OPTIONS, RATING_OPTIONS,
  REVIEW_OPTIONS, SCENES, formatDistance,
} from './config';

type Props = {
  filters: Filters;
  excluded: Excluded[];
  onApply: (f: Filters) => void;
  onRemoveExcluded: (id: string) => void;
  onClose: () => void;
};

// 像 Google Maps 的圓角小按鈕，選取時變藍色；主畫面上方的 chips 也共用這個元件
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && styles.chipOn]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

// 多選用：清單裡有就拿掉、沒有就加入
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function FilterSheet({ filters, excluded, onApply, onRemoveExcluded, onClose }: Props) {
  const [f, setF] = useState(filters);
  const [customRadius, setCustomRadius] = useState('');
  const set = (patch: Partial<Filters>) => setF({ ...f, ...patch });

  const applyCustomRadius = (text: string) => {
    setCustomRadius(text);
    const m = parseInt(text, 10);
    if (m >= 100 && m <= 5000) set({ radius: m }); // 範圍與後端驗證一致
  };

  return (
    <Modal animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="關閉篩選" />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text style={styles.title}>篩選條件</Text>
          <Pressable onPress={() => setF(DEFAULT_FILTERS)} accessibilityRole="button">
            <Text style={styles.link}>全部重設</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
          <Text style={styles.section}>搜尋範圍（目前 {formatDistance(f.radius)}）</Text>
          <View style={styles.row}>
            {RADIUS_OPTIONS.map((m) => (
              <Chip key={m} label={formatDistance(m)} selected={f.radius === m} onPress={() => set({ radius: m })} />
            ))}
          </View>
          <TextInput
            style={styles.input}
            keyboardType="number-pad"
            placeholder="自訂距離（100–5000 公尺）"
            value={customRadius}
            onChangeText={applyCustomRadius}
          />

          <Text style={styles.section}>價位</Text>
          <View style={styles.row}>
            {[1, 2, 3, 4].map((p) => (
              <Chip key={p} label={'$'.repeat(p)} selected={f.priceLevels.includes(p)}
                onPress={() => set({ priceLevels: toggle(f.priceLevels, p) })} />
            ))}
          </View>

          <Text style={styles.section}>食物種類（不選 = 全部）</Text>
          <View style={styles.row}>
            {FOOD_TYPES.map((t) => (
              <Chip key={t.id} label={t.label} selected={f.foodTypes.includes(t.id)}
                onPress={() => set({ foodTypes: toggle(f.foodTypes, t.id) })} />
            ))}
          </View>

          <View style={[styles.row, styles.switchRow]}>
            <Text style={styles.section}>現在營業中</Text>
            <Switch value={f.openNow} onValueChange={(openNow) => set({ openNow })} />
          </View>

          <Text style={styles.section}>最低星等</Text>
          <View style={styles.row}>
            {RATING_OPTIONS.map((v) => (
              <Chip key={v} label={v ? `${v.toFixed(1)} ★ 以上` : '不限'} selected={f.minRating === v}
                onPress={() => set({ minRating: v })} />
            ))}
          </View>

          <Text style={styles.section}>評論數下限</Text>
          <View style={styles.row}>
            {REVIEW_OPTIONS.map((v) => (
              <Chip key={v} label={v ? `${v} 則以上` : '不限'} selected={f.minReviews === v}
                onPress={() => set({ minReviews: v })} />
            ))}
          </View>

          <Text style={styles.section}>用餐方式</Text>
          <View style={styles.row}>
            {DINE_OPTIONS.map((d) => (
              <Chip key={d.id} label={d.label} selected={f.dineMode === d.id} onPress={() => set({ dineMode: d.id })} />
            ))}
          </View>

          <Text style={styles.section}>心情快問（影響轉盤格子大小）</Text>
          {MOOD_QUESTIONS.map((q) => (
            <View key={q.id} style={[styles.row, { alignItems: 'center', marginBottom: 8 }]}>
              <Text style={{ width: 120 }}>{q.label}</Text>
              {q.options.map((o) => (
                <Chip key={o} label={o} selected={f.mood[q.id] === o} onPress={() => set({ mood: { ...f.mood, [q.id]: o } })} />
              ))}
            </View>
          ))}

          <Text style={styles.section}>情境</Text>
          <View style={styles.row}>
            {SCENES.map((s) => (
              <Chip key={s.id} label={s.label} selected={f.scene === s.id} onPress={() => set({ scene: s.id })} />
            ))}
          </View>

          <Text style={styles.section}>排除清單（{excluded.length}）</Text>
          {excluded.length === 0 && <Text style={styles.hint}>抽到後按「不想吃」就會加進來</Text>}
          {excluded.map((e) => (
            <View key={e.id} style={styles.excludedRow}>
              <Text style={{ flex: 1 }} numberOfLines={1}>
                {e.name}
                <Text style={styles.hint}>{e.until ? `　到 ${new Date(e.until).toLocaleDateString()}` : '　永久'}</Text>
              </Text>
              <Pressable onPress={() => onRemoveExcluded(e.id)} accessibilityRole="button">
                <Text style={styles.link}>移除</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
        <Pressable style={styles.apply} onPress={() => onApply(f)} accessibilityRole="button">
          <Text style={styles.applyText}>套用</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0, maxHeight: '85%',
    backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, paddingBottom: 32,
  },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: '#DADCE0', marginBottom: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  title: { fontSize: 20, fontWeight: '600', color: '#202124' },
  section: { fontSize: 15, fontWeight: '600', color: '#202124', marginTop: 16, marginBottom: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { justifyContent: 'space-between', alignItems: 'center' },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18,
    borderWidth: 1, borderColor: '#DADCE0', backgroundColor: '#fff',
  },
  chipOn: { backgroundColor: '#E8F0FE', borderColor: '#1A73E8' },
  chipText: { color: '#3C4043', fontSize: 14 },
  chipTextOn: { color: '#1A73E8', fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#DADCE0', borderRadius: 8, padding: 10, marginTop: 8 },
  hint: { color: '#70757A', fontSize: 13 },
  excludedRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: '#F1F3F4' },
  link: { color: '#1A73E8', fontWeight: '600' },
  apply: { backgroundColor: '#1A73E8', borderRadius: 24, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  applyText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
