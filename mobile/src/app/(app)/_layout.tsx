import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '@/theme';

type IconProps = { color: ColorValue; size?: number };

function Icon({ name, color, size = 22 }: { name: string } & IconProps) {
  // Lightweight geometric icons drawn with Views — no library dependency.
  const ink: ColorValue = color ?? colors.ink;
  switch (name) {
    case 'overview':
      return (
        <View style={[styles.iconFrame, { width: size, height: size, borderColor: color }]}>
          <View style={[styles.iconBarLong, { backgroundColor: color }]} />
          <View style={[styles.iconBarShort, { backgroundColor: color }]} />
        </View>
      );
    case 'transactions':
      return (
        <View style={[styles.iconFrame, { width: size, height: size, borderColor: color }]}>
          <View style={[styles.iconArrow, { borderBottomColor: color }]} />
        </View>
      );
    case 'budgets':
      return (
        <View style={[styles.iconFrame, { width: size, height: size, borderColor: color }]}>
          <View style={[styles.iconBarWide, { backgroundColor: color }]} />
          <View style={[styles.iconBarNarrow, { backgroundColor: color }]} />
        </View>
      );
    case 'savings':
      return (
        <View style={[styles.iconFrame, { width: size, height: size, borderColor: color }]}>
          <View style={[styles.iconCircle, { borderColor: color }]} />
          <View style={[styles.iconDot, { backgroundColor: color }]} />
        </View>
      );
    case 'accounts':
      return (
        <View style={[styles.iconFrame, { width: size, height: size, borderColor: color }]}>
          <View style={[styles.iconDot, { backgroundColor: color }]} />
        </View>
      );
    case 'famille':
      return (
        <View style={[styles.iconFrame, { width: size, height: size, borderColor: color }]}>
          <View style={[styles.iconCircle, { borderColor: color }]} />
        </View>
      );
    default:
      return null;
  }
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11 },
        tabBarStyle: {
          backgroundColor: colors.canvas,
          borderTopColor: colors.line,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 64 + (Platform.OS === 'ios' ? Math.max(insets.bottom, 12) : 8),
          paddingBottom: Platform.OS === 'ios' ? insets.bottom : 8,
          paddingTop: 8,
        },
        tabBarItemStyle: { paddingVertical: 4 },
      }}
    >
      <Tabs.Screen
        name="overview"
        options={{
          title: 'Vue d’ensemble',
          tabBarIcon: ({ color, size }) => <Icon name="overview" color={color} size={size} />,
          tabBarAccessibilityLabel: 'Vue d’ensemble',
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Opérations',
          tabBarIcon: ({ color, size }) => <Icon name="transactions" color={color} size={size} />,
          tabBarAccessibilityLabel: 'Opérations',
        }}
      />
      <Tabs.Screen
        name="budgets"
        options={{
          title: 'Budgets',
          tabBarIcon: ({ color, size }) => <Icon name="budgets" color={color} size={size} />,
          tabBarAccessibilityLabel: 'Budgets',
        }}
      />
      <Tabs.Screen
        name="savings"
        options={{
          title: 'Épargne',
          tabBarIcon: ({ color, size }) => <Icon name="savings" color={color} size={size} />,
          tabBarAccessibilityLabel: 'Épargne',
        }}
      />
      <Tabs.Screen
        name="accounts"
        options={{
          title: 'Comptes',
          tabBarIcon: ({ color, size }) => <Icon name="accounts" color={color} size={size} />,
          tabBarAccessibilityLabel: 'Comptes',
        }}
      />
      <Tabs.Screen
        name="famille"
        options={{
          title: 'Famille',
          tabBarIcon: ({ color, size }) => <Icon name="famille" color={color} size={size} />,
          tabBarAccessibilityLabel: 'Famille',
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconFrame: {
    borderWidth: 1.5,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  iconBarLong: { width: '70%', height: 2, marginVertical: 1 },
  iconBarShort: { width: '40%', height: 2, marginVertical: 1 },
  iconBarWide: { width: '70%', height: 3, marginVertical: 1 },
  iconBarNarrow: { width: '35%', height: 2, marginVertical: 1 },
  iconArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  iconDot: { width: 6, height: 6, borderRadius: 3 },
  iconCircle: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
});
