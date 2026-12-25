// 篩選頁（從下方滑出）：按「搜尋」才套用條件並開始搜尋；按背景或返回鍵就是取消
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

// 像 Google Maps 的圓角小按鈕，選取時變藍色；主畫面上方的 chips 也用這個
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }}
      style={[styles.chip, selected && styles.chipOn]}>
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

// 一個篩選區塊：標題 + 一排 Chip。isOn 決定哪些亮著，onPick 是按下去要做什麼
function ChipRow<T>({ title, options, isOn, onPick }: {
  title: string; options: [T, string][]; isOn: (v: T) => boolean; onPick: (v: T) => void;
}) {
  return (
    <>
      <Text style={styles.section}>{title}</Text>
      <View style={styles.row}>
        {options.map(([v, label]) => <Chip key={label} label={label} selected={isOn(v)} onPress={() => onPick(v)} />)}
      </View>
    </>
  );
}

// 多選用：清單裡有就拿掉、沒有就加入
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function FilterSheet({ filters, excluded, onApply, onRemoveExcluded, onClose }: Props) {
  const [f, setF] = useState(filters); // 編輯中的條件，按「搜尋」才交回主畫面
  const set = (patch: Partial<Filters>) => setF({ ...f, ...patch });

  return (
    <Modal animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="關閉篩選" />
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.title}>篩選條件</Text>
          <Pressable onPress={() => setF(DEFAULT_FILTERS)} accessibilityRole="button">
            <Text style={styles.link}>全部重設</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
          <ChipRow title={`搜尋範圍（目前 ${formatDistance(f.radius)}）`} options={RADIUS_OPTIONS}
            isOn={(v) => f.radius === v} onPick={(radius) => set({ radius })} />
          <TextInput style={styles.input} keyboardType="number-pad" placeholder="自訂距離（100–5000 公尺）"
            onChangeText={(t) => +t >= 100 && +t <= 5000 && set({ radius: +t })} />

          <ChipRow title="價位" options={[1, 2, 3, 4].map((p) => [p, '$'.repeat(p)])}
            isOn={(v) => f.price_levels.includes(v)} onPick={(v) => set({ price_levels: toggle(f.price_levels, v) })} />
          <ChipRow title="食物種類（不選 = 全部）" options={FOOD_TYPES}
            isOn={(v) => f.food_types.includes(v)} onPick={(v) => set({ food_types: toggle(f.food_types, v) })} />

          <View style={[styles.row, styles.switchRow]}>
            <Text style={styles.section}>現在營業中</Text>
            <Switch value={f.open_now} onValueChange={(open_now) => set({ open_now })} />
          </View>

          <ChipRow title="最低星等" options={RATING_OPTIONS}
            isOn={(v) => f.min_rating === v} onPick={(min_rating) => set({ min_rating })} />
          <ChipRow title="評論數下限" options={REVIEW_OPTIONS}
            isOn={(v) => f.min_reviews === v} onPick={(min_reviews) => set({ min_reviews })} />
          <ChipRow title="用餐方式" options={DINE_OPTIONS}
            isOn={(v) => f.dine_mode === v} onPick={(dine_mode) => set({ dine_mode })} />

          {/* 心情快問和情境只影響轉盤格子大小，不會篩掉店 */}
          {MOOD_QUESTIONS.map((q) => (
            <ChipRow key={q.id} title={q.label} options={q.options.map((o) => [o, o])}
              isOn={(v) => f.mood[q.id] === v} onPick={(v) => set({ mood: { ...f.mood, [q.id]: v } })} />
          ))}
          <ChipRow title="情境" options={SCENES} isOn={(v) => f.scene === v} onPick={(scene) => set({ scene })} />

          <Text style={styles.section}>不想吃清單（{excluded.length}）</Text>
          {excluded.length === 0 && <Text style={styles.hint}>抽到後按「不想吃」就會加進來</Text>}
          {excluded.map((e) => (
            <View key={e.id} style={styles.excludedRow}>
              <Text style={{ flex: 1 }} numberOfLines={1}>{e.name}</Text>
              <Pressable onPress={() => onRemoveExcluded(e.id)} accessibilityRole="button">
                <Text style={styles.link}>移除</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
        <Pressable style={styles.apply} onPress={() => onApply(f)} accessibilityRole="button">
          <Text style={styles.applyText}>搜尋</Text>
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
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  title: { fontSize: 20, fontWeight: '600', color: '#202124' },
  section: { fontSize: 15, fontWeight: '600', color: '#202124', marginTop: 16, marginBottom: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { justifyContent: 'space-between', alignItems: 'center' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: '#DADCE0', backgroundColor: '#fff' },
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
