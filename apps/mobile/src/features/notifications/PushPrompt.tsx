import AsyncStorage from '@react-native-async-storage/async-storage';
import { Bell } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Button, Card, FormError, Row, Stack, Text } from '@/components/ui';
import { colors, spacing } from '@/theme/tokens';
import { InstallSteps } from './PushCard';
import { usePushStatus } from './usePush';

const DISMISSED_KEY = 'kidlog.pushPromptDismissed';

/** Home screen nudge, until notifications are on or the person says not now. */
export function PushPrompt() {
  const { status, turnOn, turningOn, error } = usePushStatus();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    void AsyncStorage.getItem(DISMISSED_KEY).then((v) => setDismissed(v === '1'));
  }, []);

  if (dismissed || (status !== 'undetermined' && status !== 'needs-install')) return null;

  const dismiss = () => {
    setDismissed(true);
    void AsyncStorage.setItem(DISMISSED_KEY, '1');
  };

  return (
    <Card>
      <Stack gap={spacing.md}>
        {status === 'needs-install' ? (
          <InstallSteps />
        ) : (
          <>
            <Row gap={spacing.md}>
              <Bell size={22} color={colors.text} />
              <Text style={{ flex: 1 }}>Get a reminder before events, and know when your partner adds something.</Text>
            </Row>
            <Button label="Turn on notifications" loading={turningOn} onPress={turnOn} />
          </>
        )}
        <Button label="Not now" tone="secondary" onPress={dismiss} />
        <FormError error={error} />
      </Stack>
    </Card>
  );
}
