import { useMutation } from '@tanstack/react-query';
import { Bell, BellOff, Share, SquarePlus } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Linking, Platform } from 'react-native';
import { Button, Card, FormError, Row, Stack, Text } from '@/components/ui';
import { colors, spacing } from '@/theme/tokens';
import { sendTestNotification } from './api';
import { usePushStatus } from './usePush';

/** Notification state of this device: turn on, install first, or send a test. */
export function PushCard({ familyId }: { familyId: string }) {
  const { status, turnOn, turningOn, error } = usePushStatus();
  const test = useMutation({ mutationFn: () => sendTestNotification(familyId) });
  if (status === null) return null;

  if (status === 'granted') {
    return (
      <Card>
        <Stack gap={spacing.md}>
          <Line icon={<Bell size={22} color={colors.sageDeep} />}>This device gets KIDLOG notifications.</Line>
          <Button label="Send a test" tone="secondary" loading={test.isPending} onPress={() => test.mutate()} />
          {test.isSuccess ? (
            <Text variant="small" color={colors.textMuted}>
              On its way. It should appear within a few seconds.
            </Text>
          ) : null}
          <FormError error={test.error} />
        </Stack>
      </Card>
    );
  }

  if (status === 'needs-install') {
    return (
      <Card>
        <InstallSteps />
      </Card>
    );
  }

  if (status === 'unavailable') {
    return (
      <Card>
        <Line icon={<BellOff size={22} color={colors.textMuted} />} muted>
          {Platform.OS === 'web'
            ? 'This browser cannot show notifications. Your choices below still apply to your other devices.'
            : 'Push notifications work in the KIDLOG app on a phone. Your choices below still apply to your other devices.'}
        </Line>
      </Card>
    );
  }

  if (status === 'denied') {
    return (
      <Card>
        <Stack gap={spacing.md}>
          <Line icon={<BellOff size={22} color={colors.text} />}>
            {Platform.OS === 'web'
              ? 'Notifications are blocked for KIDLOG. Allow them in your phone or browser settings, then come back here.'
              : 'Notifications are turned off for KIDLOG in your phone settings.'}
          </Line>
          {Platform.OS === 'web' ? null : (
            <Button label="Open phone settings" tone="secondary" onPress={() => void Linking.openSettings()} />
          )}
        </Stack>
      </Card>
    );
  }

  return (
    <Card>
      <Stack gap={spacing.md}>
        <Line icon={<BellOff size={22} color={colors.text} />}>Get reminders and family updates on this device.</Line>
        <Button label="Turn on notifications" loading={turningOn} onPress={turnOn} />
        <FormError error={error} />
      </Stack>
    </Card>
  );
}

export function InstallSteps() {
  return (
    <Stack gap={spacing.md}>
      <Line icon={<Bell size={22} color={colors.text} />}>To get notifications, add KIDLOG to your Home Screen first.</Line>
      <Line icon={<Share size={20} color={colors.textMuted} />} muted>
        Tap Share in Safari
      </Line>
      <Line icon={<SquarePlus size={20} color={colors.textMuted} />} muted>
        Choose Add to Home Screen
      </Line>
      <Text variant="small" color={colors.textMuted}>
        Then open KIDLOG from its new icon, sign in once, and tap Turn on notifications.
      </Text>
    </Stack>
  );
}

function Line({ icon, children, muted }: { icon: ReactNode; children: string; muted?: boolean }) {
  return (
    <Row gap={spacing.md}>
      {icon}
      <Text color={muted ? colors.textMuted : colors.text} style={{ flex: 1 }}>
        {children}
      </Text>
    </Row>
  );
}
