import { Image } from 'expo-image';
import { View } from 'react-native';
import { colors, fonts } from '@/theme/tokens';
import { Text } from './primitives';

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase();
}

export function Avatar({
  name,
  color = colors.sky,
  uri,
  size = 40,
  ring,
}: {
  name: string;
  color?: string;
  uri?: string | null;
  size?: number;
  ring?: boolean;
}) {
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={name}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        borderWidth: ring ? 2 : 0,
        borderColor: colors.surface,
      }}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" transition={150} />
      ) : (
        <Text style={{ fontFamily: fonts.bodySemibold, fontSize: size * 0.38, lineHeight: size * 0.46, color: colors.text }}>
          {initials(name)}
        </Text>
      )}
    </View>
  );
}

/** Overlapping avatars for "who is this for". */
export function AvatarStack({ people, size = 24, max = 4 }: { people: { name: string; color: string }[]; size?: number; max?: number }) {
  const shown = people.slice(0, max);
  return (
    <View style={{ flexDirection: 'row' }}>
      {shown.map((p, i) => (
        <View key={`${p.name}-${i}`} style={{ marginLeft: i === 0 ? 0 : -size * 0.3 }}>
          <Avatar name={p.name} color={p.color} size={size} ring />
        </View>
      ))}
      {people.length > max ? (
        <View style={{ marginLeft: -size * 0.3 }}>
          <Avatar name={`+ ${people.length - max}`} color={colors.surfaceMuted} size={size} ring />
        </View>
      ) : null}
    </View>
  );
}
