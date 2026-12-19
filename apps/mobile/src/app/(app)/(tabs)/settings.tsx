import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Bell, ChevronRight, LogOut, Palette, Tablet, UserPlus, Users } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Avatar, Card, ColorPicker, Divider, FormError, Row, Screen, Stack, Text } from '@/components/ui';
import { updateMember } from '@/features/family/api';
import { isParentRole, useFamily, useMembers } from '@/features/family/hooks';
import { qk, queryClient } from '@/lib/query';
import { signOutEverywhereOnThisPhone } from '@/features/notifications/push';
import { colors, spacing } from '@/theme/tokens';

const ROLE_LABEL: Record<string, string> = { admin: 'Admin', parent: 'Parent', caregiver: 'Caregiver', dashboard: 'Display' };

export default function SettingsScreen() {
  const { family, member } = useFamily();
  const members = useMembers(family.id);
  const [editingColor, setEditingColor] = useState(false);
  const isAdmin = member.role === 'admin';

  const color = useMutation({
    mutationFn: (c: string) => updateMember(member.id, { color: c }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.members(family.id) });
      queryClient.invalidateQueries({ queryKey: ['memberships'] });
    },
  });

  return (
    <Screen>
      <Text variant="title">Settings</Text>

      <Card>
        <Row gap={spacing.md}>
          <Avatar name={member.display_name || '?'} color={member.color} size={52} />
          <View style={{ flex: 1 }}>
            <Text variant="heading">{member.display_name}</Text>
            <Text color={colors.textMuted}>
              {ROLE_LABEL[member.role]} · {family.name}
            </Text>
          </View>
        </Row>
      </Card>

      <Text variant="caption" color={colors.textMuted}>
        Family
      </Text>
      <Card padded={false}>
        <Item icon={<Users size={20} color={colors.text} />} label="Members">
          <Stack gap={spacing.sm} style={{ paddingTop: spacing.sm }}>
            {(members.data ?? []).map((m) => (
              <Row key={m.id} gap={spacing.sm}>
                <Avatar name={m.display_name || '?'} color={m.color} size={28} />
                <Text style={{ flex: 1 }}>{m.display_name || 'Unnamed'}</Text>
                <Text variant="small" color={colors.textMuted}>
                  {ROLE_LABEL[m.role]}
                </Text>
              </Row>
            ))}
          </Stack>
        </Item>
        <Divider style={{ marginLeft: 56 }} />
        {isAdmin ? (
          <>
            <Item icon={<UserPlus size={20} color={colors.text} />} label="Invite a parent" onPress={() => router.push('/settings/invite')} />
            <Divider style={{ marginLeft: 56 }} />
          </>
        ) : null}
        <Item icon={<Palette size={20} color={colors.text} />} label="My colour" onPress={() => setEditingColor(!editingColor)}>
          {editingColor ? (
            <View style={{ paddingTop: spacing.md }}>
              <ColorPicker value={member.color} onChange={(c) => color.mutate(c)} />
              <FormError error={color.error} />
            </View>
          ) : null}
        </Item>
        {isParentRole(member.role) ? (
          <>
            <Divider style={{ marginLeft: 56 }} />
            <Item icon={<Tablet size={20} color={colors.text} />} label="Family display" onPress={() => router.push('/settings/display')} />
          </>
        ) : null}
      </Card>

      <Text variant="caption" color={colors.textMuted}>
        Account
      </Text>
      <Card padded={false}>
        <Item icon={<Bell size={20} color={colors.text} />} label="Notifications" onPress={() => router.push('/settings/notifications')} />
        <Divider style={{ marginLeft: 56 }} />
        <Item icon={<LogOut size={20} color={colors.danger} />} label="Sign out" danger onPress={() => void signOutEverywhereOnThisPhone()} />
      </Card>
      <Text variant="small" color={colors.textFaint} align="center">
        Data export and family deletion arrive in a coming update.
      </Text>
    </Screen>
  );
}

function Item({ icon, label, onPress, children, danger }: { icon: ReactNode; label: string; onPress?: () => void; children?: ReactNode; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [{ padding: spacing.lg }, pressed && { backgroundColor: colors.surfaceMuted }]} accessibilityRole={onPress ? 'button' : undefined}>
      <Row gap={spacing.lg}>
        {icon}
        <Text variant="bodyStrong" color={danger ? colors.danger : colors.text} style={{ flex: 1 }}>
          {label}
        </Text>
        {onPress && !danger ? <ChevronRight size={18} color={colors.textMuted} /> : null}
      </Row>
      {children ? <View style={{ paddingLeft: 36 }}>{children}</View> : null}
    </Pressable>
  );
}
