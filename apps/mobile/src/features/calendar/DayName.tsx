import { View, type StyleProp, type TextStyle } from 'react-native';
import { Text } from '@/components/ui';
import { colors, radius } from '@/theme/tokens';

/** A weekday name, on a soft orange pill when that day has events. */
export function DayName({
  label,
  hasEvents,
  textStyle,
  color,
  night = false,
}: {
  label: string;
  hasEvents: boolean;
  textStyle: StyleProp<TextStyle>;
  color: string;
  night?: boolean;
}) {
  return (
    <View
      style={{
        paddingHorizontal: 7,
        paddingVertical: 1,
        borderRadius: radius.pill,
        backgroundColor: hasEvents ? (night ? colors.night.eventDay : colors.eventDay) : 'transparent',
      }}
    >
      <Text style={[textStyle, { color: hasEvents ? colors.text : color }]} numberOfLines={1} accessibilityLabel={hasEvents ? `${label}, has events` : label}>
        {label}
      </Text>
    </View>
  );
}
