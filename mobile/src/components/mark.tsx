import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme';

export function Mark({ size = 44 }: { size?: number }) {
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.32 }]}>
      <Text style={[styles.letter, { fontSize: size * 0.48 }]}>F</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.lime,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  letter: {
    fontFamily: fonts.black,
    color: colors.ink,
  },
});
