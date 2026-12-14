import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { WalletMascot } from '@/components/wallet-mascot';
import { claimCelebration } from '@/lib/celebration-receipt';
import { motion, useReducedMotion } from '@/lib/motion';
import { colors, fonts } from '@/theme';

export function SavingsCelebration({ achievementId, goalName }: { achievementId?: string | null; goalName: string }) {
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(false);
  const hop = useRef(new Animated.Value(0)).current;
  const spark = useRef(new Animated.Value(0)).current;
  const claimed = useRef<string | null>(null);

  useEffect(() => {
    if (!achievementId || claimed.current === achievementId) return;
    claimed.current = achievementId;
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    void claimCelebration(achievementId).then((first) => {
      if (!alive || !first) return;
      setActive(true);
      timers.push(setTimeout(() => alive && setActive(false), 2400));
    });
    return () => { alive = false; timers.forEach(clearTimeout); };
  }, [achievementId]);

  useEffect(() => {
    if (!active || reduceMotion) return;
    hop.setValue(0);
    spark.setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.timing(hop, { toValue: 1, duration: motion.transition, easing: motion.enter, useNativeDriver: true }),
        Animated.timing(hop, { toValue: 0, duration: motion.transition, easing: motion.exit, useNativeDriver: true }),
      ]),
      Animated.timing(spark, { toValue: 1, duration: motion.transition * 2, easing: motion.enter, useNativeDriver: true }),
    ]).start();
  }, [active, reduceMotion, hop, spark]);

  if (!active) return null;
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.box}>
      <Animated.View style={{ transform: [{ translateY: hop.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) }] }}>
        <WalletMascot width={72} height={60} />
      </Animated.View>
      <Animated.View style={[styles.spark, { opacity: spark.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: spark.interpolate({ inputRange: [0, 1], outputRange: [0, 2.4] }) }] }]} />
      <Text style={styles.text}>Objectif atteint : {goalName} !</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.lilac, borderRadius: 18, padding: 14 },
  spark: { position: 'absolute', top: 8, right: 10, width: 14, height: 14, borderRadius: 7, backgroundColor: colors.lime },
  text: { flex: 1, fontFamily: fonts.semibold, color: colors.ink, fontSize: 16 },
});
