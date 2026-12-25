// 抽中時的彩帶特效（組員 Streamlit 版的 confetti 改寫成 React Native 動畫）
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';

const COLORS = ['#ff5a5f', '#ffb703', '#06d6a0', '#4cc9f0', '#b388ff', '#ff8fab'];

// 抽中時從畫面上方灑下 60 片彩帶，2.8 秒後自己消失
export default function Confetti() {
  const { width, height } = useWindowDimensions();
  const [pieces] = useState(() =>
    Array.from({ length: 60 }, () => ({
      x: Math.random() * width,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      delay: Math.random() * 1000,
      fall: new Animated.Value(0),
    })),
  );

  useEffect(() => {
    Animated.parallel(
      pieces.map((p) =>
        Animated.timing(p.fall, {
          toValue: 1, duration: 2800, delay: p.delay, easing: Easing.in(Easing.quad), useNativeDriver: true,
        }),
      ),
    ).start();
  }, [pieces]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute', left: p.x, top: -20, width: 9, height: 15, backgroundColor: p.color,
            opacity: p.fall.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateY: p.fall.interpolate({ inputRange: [0, 1], outputRange: [0, height * 1.05] }) },
              { rotate: p.fall.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '720deg'] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}
