import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BLOOD_GROUPS, colors, radius, type BloodGroup } from '@/lib/theme';

export function BloodGroupPicker({
  value,
  onChange,
  disabled,
}: {
  value?: BloodGroup;
  onChange: (group: BloodGroup) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Blood group">
      {BLOOD_GROUPS.map((group) => {
        const selected = group === value;
        return (
          <Pressable
            key={group}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(group)}
            style={[styles.cell, selected && styles.cellSelected]}
          >
            <Text style={[styles.text, selected && styles.textSelected]}>{group}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: {
    width: '22.5%',
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  text: { fontSize: 16, fontWeight: '700', color: colors.text },
  textSelected: { color: '#FFFFFF' },
});
