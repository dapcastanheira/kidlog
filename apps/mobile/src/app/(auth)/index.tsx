import { router } from 'expo-router';
import { Tablet } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button, Screen, Stack, Text } from '@/components/ui';
import { colors, radius, spacing } from '@/theme/tokens';

export default function Welcome() {
  return (
    <Screen scroll={false} edges={['top', 'bottom']}>
      <View style={styles.wrap}>
        <Animated.View entering={FadeInDown.duration(500)} style={styles.art} accessible={false}>
          <View style={[styles.blob, { backgroundColor: colors.sky, left: 10, top: 30 }]} />
          <View style={[styles.blob, { backgroundColor: colors.lavender, left: 90, top: 0, width: 110, height: 110 }]} />
          <View style={[styles.blob, { backgroundColor: colors.peach, left: 60, top: 100, width: 80, height: 80 }]} />
          <View style={[styles.blob, { backgroundColor: colors.sage, left: 150, top: 90, width: 70, height: 70 }]} />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).duration(500)}>
          <Stack gap={spacing.sm}>
            <Text variant="caption" color={colors.sageDeep}>
              KIDLOG
            </Text>
            <Text variant="hero">Family life, in sync.</Text>
            <Text color={colors.textMuted}>
              One shared calendar, tasks and children's health records for both parents, plus a calm display for the kitchen wall.
            </Text>
          </Stack>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(240).duration(500)} style={{ gap: spacing.md }}>
          <Button label="Create an account" size="lg" onPress={() => router.push('/(auth)/sign-up')} />
          <Button label="I already have an account" tone="secondary" size="lg" onPress={() => router.push('/(auth)/sign-in')} />
          <Button
            label="Set up this device as a family display"
            tone="ghost"
            icon={<Tablet size={18} color={colors.text} />}
            onPress={() => router.push('/(auth)/pair')}
          />
        </Animated.View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: spacing.xxl, justifyContent: 'space-between', maxWidth: 520, width: '100%', alignSelf: 'center' },
  art: { height: 200, marginTop: spacing.xxl },
  blob: { position: 'absolute', width: 96, height: 96, borderRadius: radius.pill, opacity: 0.9 },
});
