import { pinSchema } from '@kidlog/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ArrowDown, ArrowUp, ChevronLeft, Eye, EyeOff, Moon, Tablet } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Chip, Divider, EmptyState, ErrorState, FieldLabel, FormError, IconButton, LoadingState, Row, Screen, Segmented, Stack, SwitchRow, Text, TextField } from '@/components/ui';
import {
  createPairingCode,
  fetchDevices,
  MODE_LABELS,
  revokeDevice,
  setPin,
  updateConfig,
  updateWidget,
  WIDGET_LABELS,
  type DashboardDevice,
  type DashboardMode,
} from '@/features/dashboard/api';
import { HEARTBEAT_MS } from '@/features/dashboard/useDisplayUpkeep';
import { useFamily } from '@/features/family/hooks';
import { formatTime } from '@/lib/dates';
import { qk, queryClient } from '@/lib/query';
import { colors, radius, spacing } from '@/theme/tokens';

export default function DisplaySettings() {
  const { family } = useFamily();
  const devices = useQuery({ queryKey: qk.dashboardDevices(family.id), queryFn: () => fetchDevices(family.id) });
  const [code, setCode] = useState<{ code: string; expires_at: string } | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [code]);

  // Poll for the new device while a code is showing.
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => devices.refetch(), 3000);
    return () => clearInterval(t);
  }, [code, devices]);

  const pair = useMutation({ mutationFn: () => createPairingCode(family.id, 'Kitchen tablet'), onSuccess: setCode });
  const secondsLeft = code ? Math.max(0, Math.round((new Date(code.expires_at).getTime() - now) / 1000)) : 0;

  return (
    <Screen edges={['top', 'bottom']}>
      <IconButton icon={<ChevronLeft size={22} color={colors.text} />} onPress={() => router.back()} accessibilityLabel="Back" />
      <Text variant="title">Family display</Text>
      <Text color={colors.textMuted}>An always-on tablet for the kitchen. It shows the calendar, tasks and shopping list, and never medical details.</Text>

      <Card tone="sage">
        <Stack gap={spacing.md}>
          <Row gap={spacing.md}>
            <Tablet size={22} color={colors.text} />
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              Pair a tablet
            </Text>
          </Row>
          {code && secondsLeft > 0 ? (
            <Stack gap={spacing.sm}>
              <Text variant="small">On the tablet, open KIDLOG, tap "Set up this device as a family display" and enter:</Text>
              <Text style={{ fontSize: 44, letterSpacing: 10, textAlign: 'center' }} variant="title" selectable>
                {code.code}
              </Text>
              <Text variant="small" color={colors.textMuted} align="center">
                Expires in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
              </Text>
            </Stack>
          ) : (
            <Button label="Show pairing code" onPress={() => pair.mutate()} loading={pair.isPending} />
          )}
          <FormError error={pair.error} />
        </Stack>
      </Card>

      {devices.isLoading ? (
        <LoadingState />
      ) : devices.error ? (
        <ErrorState error={devices.error} onRetry={() => devices.refetch()} />
      ) : (devices.data ?? []).length === 0 ? (
        <EmptyState compact title="No displays paired yet" />
      ) : (
        (devices.data ?? []).map((d) => <DeviceCard key={d.id} device={d} familyId={family.id} tz={family.timezone} />)
      )}
    </Screen>
  );
}

function DeviceCard({ device, familyId, tz }: { device: DashboardDevice; familyId: string; tz: string }) {
  const config = device.config;
  const [mode, setMode] = useState<DashboardMode>(config?.mode ?? 'overview');
  const [pin, setPinText] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: qk.dashboardDevices(familyId) });

  const patch = useMutation({
    mutationFn: (p: Parameters<typeof updateConfig>[1]) => updateConfig(config?.id as string, p),
    onSuccess: invalidate,
  });
  const widget = useMutation({
    mutationFn: ({ id, p }: { id: string; p: Parameters<typeof updateWidget>[1] }) => updateWidget(id, p),
    onSuccess: invalidate,
  });
  const pinMut = useMutation({ mutationFn: (v: string | null) => setPin(device.id, v), onSuccess: () => { setPinText(''); invalidate(); } });
  const revoke = useMutation({ mutationFn: () => revokeDevice(device.id), onSuccess: invalidate });

  if (!config) return null;
  const online = device.last_seen_at && Date.now() - new Date(device.last_seen_at).getTime() < 2.5 * HEARTBEAT_MS;
  const widgets = config.widgets.filter((w) => w.mode === mode).sort((a, b) => a.position - b.position);

  const move = (index: number, dir: -1 | 1) => {
    const a = widgets[index];
    const b = widgets[index + dir];
    if (!a || !b) return;
    widget.mutate({ id: a.id, p: { position: b.position } });
    widget.mutate({ id: b.id, p: { position: a.position } });
  };

  return (
    <Card>
      <Stack gap={spacing.lg}>
        <Row justify="space-between">
          <Stack gap={2} style={{ flex: 1 }}>
            <Text variant="heading">{device.name}</Text>
            <Row gap={spacing.xs}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: online ? colors.success : colors.textFaint }} />
              <Text variant="small" color={colors.textMuted}>
                {online ? 'Online now' : device.last_seen_at ? `Last seen ${formatTime(device.last_seen_at, tz)}` : 'Not seen yet'}
              </Text>
            </Row>
          </Stack>
        </Row>

        <Stack gap={spacing.sm}>
          <FieldLabel>Showing on the tablet</FieldLabel>
          <Row gap={spacing.sm} wrap>
            {(Object.keys(MODE_LABELS) as DashboardMode[]).map((m) => (
              <Chip key={m} label={MODE_LABELS[m]} selected={config.mode === m} onPress={() => patch.mutate({ mode: m })} />
            ))}
          </Row>
        </Stack>

        <Divider />
        <Stack gap={spacing.sm}>
          <FieldLabel>Widgets</FieldLabel>
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: 'overview', label: 'Overview' },
              { value: 'calendar', label: 'Calendar' },
              { value: 'wall', label: 'Wall' },
            ]}
          />
          {widgets.map((w, i) => (
            <Row key={w.id} gap={spacing.sm} style={{ minHeight: 44 }}>
              <Pressable onPress={() => widget.mutate({ id: w.id, p: { enabled: !w.enabled } })} hitSlop={8} accessibilityRole="switch" accessibilityState={{ checked: w.enabled }} accessibilityLabel={WIDGET_LABELS[w.widget_key]}>
                {w.enabled ? <Eye size={20} color={colors.text} /> : <EyeOff size={20} color={colors.textFaint} />}
              </Pressable>
              <Text style={{ flex: 1 }} color={w.enabled ? colors.text : colors.textFaint}>
                {WIDGET_LABELS[w.widget_key] ?? w.widget_key}
              </Text>
              <Pressable
                onPress={() => widget.mutate({ id: w.id, p: { size: w.size === 'small' ? 'medium' : w.size === 'medium' ? 'large' : 'small' } })}
                style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted }}
                accessibilityLabel={`Size ${w.size}`}
              >
                <Text variant="small">{w.size}</Text>
              </Pressable>
              <IconButton tone="clear" size={32} icon={<ArrowUp size={16} color={i === 0 ? colors.textFaint : colors.text} />} onPress={() => move(i, -1)} accessibilityLabel="Move up" />
              <IconButton tone="clear" size={32} icon={<ArrowDown size={16} color={i === widgets.length - 1 ? colors.textFaint : colors.text} />} onPress={() => move(i, 1)} accessibilityLabel="Move down" />
            </Row>
          ))}
        </Stack>

        <Divider />
        <SwitchRow
          label="Privacy mode"
          description="Hide event titles; show only times and colours. Useful when visitors are over."
          value={config.privacy_mode}
          onChange={(v) => patch.mutate({ privacy_mode: v })}
        />
        <SwitchRow label="Photo slideshow" description="Used by the Family Wall and the screensaver." value={config.photo_slideshow} onChange={(v) => patch.mutate({ photo_slideshow: v })} />
        <Stack gap={spacing.sm}>
          <Row gap={spacing.sm}>
            <Moon size={18} color={colors.text} />
            <FieldLabel>Night mode</FieldLabel>
          </Row>
          <Row gap={spacing.sm} wrap>
            {(['auto', 'day', 'night'] as const).map((t) => (
              <Chip key={t} label={t === 'auto' ? `Auto (${config.night_starts.slice(0, 5)} to ${config.night_ends.slice(0, 5)})` : t === 'day' ? 'Always day' : 'Always night'} selected={config.theme === t} onPress={() => patch.mutate({ theme: t })} />
            ))}
          </Row>
          <Row gap={spacing.sm} wrap>
            <Text variant="small" color={colors.textMuted}>
              Dim to
            </Text>
            {[0.1, 0.25, 0.4].map((b) => (
              <Chip key={b} label={`${Math.round(b * 100)}%`} selected={Number(config.dim_brightness) === b} onPress={() => patch.mutate({ dim_brightness: b })} />
            ))}
            <Text variant="small" color={colors.textMuted}>
              Screensaver after
            </Text>
            {[null, 10, 30].map((m) => (
              <Chip key={String(m)} label={m ? `${m} min` : 'Off'} selected={config.screensaver_after_minutes === m} onPress={() => patch.mutate({ screensaver_after_minutes: m })} />
            ))}
          </Row>
        </Stack>

        <Divider />
        <Stack gap={spacing.sm}>
          <FieldLabel>{config.pin_enabled ? 'PIN is on' : 'PIN lock'}</FieldLabel>
          <Text variant="small" color={colors.textMuted}>
            A PIN stops children or visitors from leaving dashboard mode or changing anything on the tablet.
          </Text>
          <Row gap={spacing.sm}>
            <View style={{ flex: 1 }}>
              <TextField placeholder="4 to 8 digits" value={pin} onChangeText={(t) => setPinText(t.replace(/\D/g, '').slice(0, 8))} keyboardType="number-pad" secureTextEntry error={pinError ?? undefined} />
            </View>
            <Button
              label="Set"
              onPress={() => {
                const r = pinSchema.safeParse(pin);
                setPinError(r.success ? null : (r.error.issues[0]?.message ?? 'Invalid PIN'));
                if (r.success) pinMut.mutate(pin);
              }}
              loading={pinMut.isPending}
            />
          </Row>
          {config.pin_enabled ? <Button label="Remove PIN" tone="ghost" onPress={() => pinMut.mutate(null)} /> : null}
        </Stack>
        <FormError error={patch.error ?? widget.error ?? pinMut.error ?? revoke.error} />
        <Button label="Unpair this tablet" tone="danger" onPress={() => revoke.mutate()} loading={revoke.isPending} />
      </Stack>
    </Card>
  );
}
