import { useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

const COLORS = ['#4285F4', '#EA4335', '#FBBC05', '#34A853', '#AB47BC', '#00ACC1'];

type Props = { labels: string[]; size: number; onResult: (index: number) => void };

export default function Wheel({ labels, size, onResult }: Props) {
  const [rotation] = useState(() => new Animated.Value(0));
  const current = useRef(0);
  const [spinning, setSpinning] = useState(false);
  const n = labels.length;
  const r = size / 2;
  const seg = 360 / n;

  // 角度從正上方開始、順時針計算
  const point = (deg: number, radius = r) => {
    const rad = (deg * Math.PI) / 180;
    return [r + radius * Math.sin(rad), r - radius * Math.cos(rad)];
  };

  const spin = () => {
    if (spinning || n === 0) return;
    setSpinning(true);
    const index = Math.floor(Math.random() * n);
    const center = (index + 0.5) * seg;
    // 轉 5 圈以上，最後讓中選那格的中心停在上方指針
    const target = current.current - (current.current % 360) + 360 * 5 + (360 - center);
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

  // 店名靠外緣對齊（外緣最寬）；字級取 7 個字最內側那端仍不超出格子的大小
  // shortcut: 超過約 120 家字會小於 6，看不清楚時再加點格子放大或指針店名
  const segRad = (2 * Math.PI) / n;
  const fontSize = Math.min(13, (segRad * (r - 4)) / (1 + 7 * segRad));
  const rotate = rotation.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'] });

  return (
    <View style={{ width: size, height: size + 12, alignItems: 'center' }}>
      <View style={styles.pointer} />
      <Animated.View style={{ transform: [{ rotate }], marginTop: 12 }}>
        <Svg width={size} height={size}>
          {n === 1 ? (
            <Circle cx={r} cy={r} r={r} fill={COLORS[0]} />
          ) : (
            labels.map((_, i) => {
              const [x0, y0] = point(i * seg);
              const [x1, y1] = point((i + 1) * seg);
              // 顏色數若剛好讓最後一格和第一格同色，就換一個顏色
              const color = i === n - 1 && n % COLORS.length === 1 ? COLORS[2] : COLORS[i % COLORS.length];
              return (
                <Path
                  key={i}
                  d={`M${r},${r} L${x0},${y0} A${r},${r} 0 ${seg > 180 ? 1 : 0} 1 ${x1},${y1} Z`}
                  fill={color}
                  stroke="#fff"
                  strokeWidth={n > 40 ? 0.5 : 1}
                />
              );
            })
          )}
          {labels.map((label, i) => {
            const center = (i + 0.5) * seg;
            const text = label.length > 6 ? label.slice(0, 6) + '…' : label;
            return (
              <G key={`t${i}`} rotation={center - 90} origin={`${r}, ${r}`}>
                <SvgText x={size - 4} y={r + fontSize / 3} fill="#fff" fontSize={fontSize} fontWeight="bold" textAnchor="end">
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
