import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { colors } from '@/lib/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

// A tab bar icon: the filled icon on the selected tab, the outline otherwise.
// The tab bar passes our tint colours, which are plain strings.
export function tabIcon(outline: IconName, filled: IconName) {
  function TabBarIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <Ionicons name={focused ? filled : outline} size={size} color={typeof color === 'string' ? color : colors.muted} />;
  }
  return TabBarIcon;
}
