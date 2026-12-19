import { useMutation, useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Copy, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { Share } from 'react-native';
import { FormSheet } from '@/components/FormSheet';
import { Button, Card, Divider, FormError, Row, Stack, Text, TextField } from '@/components/ui';
import { createInvitation, fetchInvitations, invitationLink, revokeInvitation } from '@/features/family/api';
import { useFamily } from '@/features/family/hooks';
import { formatDay } from '@/lib/dates';
import { qk, queryClient } from '@/lib/query';
import { colors, spacing } from '@/theme/tokens';

export default function InviteParent() {
  const { family } = useFamily();
  const [email, setEmail] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const invitations = useQuery({ queryKey: qk.invitations(family.id), queryFn: () => fetchInvitations(family.id) });

  const create = useMutation({
    mutationFn: () => createInvitation(family.id, email.trim() || null),
    onSuccess: (row) => {
      setLink(invitationLink(row.token));
      setCopied(false);
      queryClient.invalidateQueries({ queryKey: qk.invitations(family.id) });
    },
  });
  const revoke = useMutation({
    mutationFn: revokeInvitation,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.invitations(family.id) }),
  });

  const pending = (invitations.data ?? []).filter((i) => !i.accepted_at && !i.revoked_at && new Date(i.expires_at) > new Date());

  return (
    <FormSheet title="Invite a parent" onSave={() => create.mutate()} saving={create.isPending} saveLabel={link ? 'Create another link' : 'Create invite link'}>
      <Text color={colors.textMuted}>
        The other parent opens the link on their phone, creates an account and joins {family.name}. Links work once and expire after 7 days.
      </Text>
      <TextField
        label="Their email (optional)"
        hint="If you add it, only that email address can use the link."
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <FormError error={create.error} />
      {link ? (
        <Card tone="sage">
          <Stack gap={spacing.md}>
            <Text variant="bodyStrong">Invite link ready</Text>
            <Text selectable variant="small">
              {link}
            </Text>
            <Row gap={spacing.sm}>
              <Button
                label={copied ? 'Copied' : 'Copy'}
                tone="secondary"
                icon={<Copy size={16} color={colors.text} />}
                onPress={async () => {
                  await Clipboard.setStringAsync(link);
                  setCopied(true);
                }}
                style={{ flex: 1 }}
              />
              <Button
                label="Share"
                icon={<Share2 size={16} color={colors.canvas} />}
                onPress={() => Share.share({ message: `Join our family on KIDLOG: ${link}` })}
                style={{ flex: 1 }}
              />
            </Row>
          </Stack>
        </Card>
      ) : null}
      {pending.length ? (
        <Stack gap={spacing.sm}>
          <Text variant="caption" color={colors.textMuted}>
            Open invitations
          </Text>
          <Card>
            {pending.map((i, idx) => (
              <Stack key={i.id} gap={spacing.xs}>
                {idx > 0 ? <Divider style={{ marginVertical: spacing.sm }} /> : null}
                <Row justify="space-between">
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="bodyStrong">{i.email ?? 'Anyone with the link'}</Text>
                    <Text variant="small" color={colors.textMuted}>
                      Expires {formatDay(i.expires_at, family.timezone, 'd MMM')}
                    </Text>
                  </Stack>
                  <Button label="Cancel" tone="ghost" onPress={() => revoke.mutate(i.id)} />
                </Row>
              </Stack>
            ))}
          </Card>
        </Stack>
      ) : null}
    </FormSheet>
  );
}
