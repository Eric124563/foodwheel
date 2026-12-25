// 轉盤元件：用 SVG 畫扇形，依權重決定每格大小，按中間「轉！」依權重抽籤並播放旋轉動畫
// labels：店名；weights：每家權重（後端 weights.py 算的）；onResult：轉完回傳抽中第幾家
import { useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

const COLORS = ['#4285F4', '#EA4335', '#FBBC05', '#34A853', '#AB47BC', '#00ACC1'];

type Props = { labels: string[]; weights: number[]; size: number; onResult: (index: number) => void };

export default function Wheel({ labels, weights, size, onResult }: Props) {
  const [rotation] = useState(() => new Animated.Value(0));
  const current = useRef(0);
  const [spinning, setSpinning] = useState(false);
  const n = labels.length;
  const r = size / 2;

  // 依權重比例切格子：spans 記錄每家店的 (起始角, 結束角)，0 度在正上方、順時針
  const total = weights.reduce((a, b) => a + b, 0);
  const spans: [number, number][] = [];
  weights.reduce((start, w) => {
    const end = start + (360 * w) / total;
    spans.push([start, end]);
    return end;
  }, 0);

  // 角度 → SVG 座標（0 度在正上方、順時針）；SVG 的 0 度原本在右邊，所以用 sin/cos 對調
  const point = (deg: number, radius = r) => {
    const rad = (deg * Math.PI) / 180;
    return [r + radius * Math.sin(rad), r - radius * Math.cos(rad)];
  };

  const spin = () => {
    if (spinning || n === 0) return;
    setSpinning(true);
    // 依權重抽籤：格子越大越容易中
    let x = Math.random() * total;
    let index = weights.findIndex((w) => (x -= w) < 0);
    if (index < 0) index = n - 1;
    const [a, b] = spans[index];
    const stop = a + (b - a) * (0.15 + Math.random() * 0.7); // 停在格子內隨機位置，不會每次都停正中間
    // 轉 5 圈以上，三次方緩動減速，讓 stop 那個角度停在上方指針
    const target = current.current - (current.current % 360) + 360 * 5 + (360 - stop);
    current.current = target;
    Animated.timing(rotation, {
      toValue: target,
      duration: 4000,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setSpinning(false);
      onResult(index);
    });
  };

  const rotate = rotation.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'] });

  return (
    <View style={{ width: size, height: size + 12, alignItems: 'center' }}>
      <View style={styles.pointer} />
      <Animated.View style={{ transform: [{ rotate }], marginTop: 12 }}>
        <Svg width={size} height={size}>
          {n === 1 ? (
            <Circle cx={r} cy={r} r={r} fill={COLORS[0]} />
          ) : (
            spans.map(([a, b], i) => {
              const [x0, y0] = point(a);
              const [x1, y1] = point(b);
              // 顏色數若剛好讓最後一格和第一格同色，就換一個顏色
              const color = i === n - 1 && n % COLORS.length === 1 ? COLORS[2] : COLORS[i % COLORS.length];
              return (
                <Path
                  key={i}
                  d={`M${r},${r} L${x0},${y0} A${r},${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x1},${y1} Z`}
                  fill={color}
                  stroke="#fff"
                  strokeWidth={n > 40 ? 0.5 : 1}
                />
              );
            })
          )}
          {spans.map(([a, b], i) => {
            const center = (a + b) / 2;
            const label = labels[i];
            const text = label.length > 6 ? label.slice(0, 6) + '…' : label;
            // 店名靠外緣排；字級取「7 個字最內側那端仍不超出這一格」的大小，格子越大字越大
            // shortcut: 店太多（約 120 家以上）字會小於 6，看不清楚時再加點格子放大
            const segRad = Math.min(((b - a) * Math.PI) / 180, 1);
            const fontSize = Math.min(13, (segRad * (r - 4)) / (1 + 7 * segRad));
            // 防倒置：左半圈的字轉 180° 再從外緣往內排，才不會上下顛倒
            const flip = center > 180;
            return (
              <G key={`t${i}`} rotation={flip ? center + 90 : center - 90} origin={`${r}, ${r}`}>
                <SvgText x={flip ? 4 : size - 4} y={r + fontSize / 3} fill="#fff" fontSize={fontSize}
                  fontWeight="bold" textAnchor={flip ? 'start' : 'end'}>
                  {text}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      </Animated.View>
      <Pressable
        onPress={spin}
        accessibilityRole="button"
        accessibilityLabel="轉動輪盤"
        style={[styles.hub, { top: 12 + r - 32, left: r - 32 }, spinning && { opacity: 0.6 }]}
      >
        <Text style={styles.hubText}>{spinning ? '…' : '轉！'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pointer: {
    position: 'absolute',
    top: 0,
    zIndex: 2,
    width: 0,
    height: 0,
    borderLeftWidth: 12,
    borderRightWidth: 12,
    borderTopWidth: 24,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#202124',
  },
  hub: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  hubText: { fontSize: 18, fontWeight: 'bold', color: '#1A73E8' },
});
