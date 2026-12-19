import { useMutation } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { Camera, ChevronLeft, Pencil, ShieldCheck, Star, Stethoscope, Syringe } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Avatar, Button, Card, Divider, EmptyState, ErrorState, FormError, IconButton, LoadingState, Row, Screen, Segmented, Stack, Text, TextField } from '@/components/ui';
import { EventCard } from '@/features/calendar/EventCard';
import { useCategoryMap, useOccurrences, usePeople } from '@/features/calendar/hooks';
import { addMilestone, uploadChildPhoto } from '@/features/children/api';
import { ageLabel, useChildHealth, useChildren, useMilestones, usePhotoUrl } from '@/features/children/hooks';
import { isParentRole, useFamily } from '@/features/family/hooks';
import { addDaysIn, formatDay, formatTime, startOfDayIn } from '@/lib/dates';
import { qk, queryClient } from '@/lib/query';
import { colors, spacing } from '@/theme/tokens';

type Section = 'overview' | 'health' | 'activities' | 'milestones';

export default function ChildProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { family, member } = useFamily();
  const tz = family.timezone;
  const canSeeHealth = isParentRole(member.role);
  const children = useChildren(family.id);
  const child = children.data?.find((c) => c.id === id);
  const photo = usePhotoUrl(child?.photo_path);
  const [section, setSection] = useState<Section>('overview');

  const from = startOfDayIn(new Date(), tz);
  const occ = useOccurrences(family.id, from, addDaysIn(from, 60, tz));
  const { byId } = usePeople(family.id);
  const categories = useCategoryMap(family.id);
  const childEvents = useMemo(() => (occ.data ?? []).filter((o) => o.event.attendees.some((a) => a.child_id === id)), [occ.data, id]);
  const health = useChildHealth(family.id, id, canSeeHealth);
  const milestones = useMilestones(family.id, id);

  const upload = useMutation({
    mutationFn: async () => {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
      const asset = result.assets?.[0];
      if (result.canceled || !asset) return;
      await uploadChildPhoto(family.id, id, asset.uri, asset.mimeType ?? 'image/jpeg');
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.children(family.id) }),
  });

  if (children.isLoading) return <LoadingState />;
  if (children.error && !children.data) return <ErrorState error={children.error} onRetry={() => children.refetch()} />;
  if (!child) {
    return (
      <Screen>
        <EmptyState title="Profile not found" action={{ label: 'Back', onPress: () => router.back() }} />
      </Screen>
    );
  }

  const nextVaccine = (health.data?.vaccinations ?? [])
    .filter((v) => v.next_due_on && v.next_due_on >= formatDay(new Date(), tz, 'yyyy-MM-dd'))
    .sort((a, b) => (a.next_due_on ?? '').localeCompare(b.next_due_on ?? ''))[0];

  return (
    <Screen edges={['top', 'bottom']}>
      <Row justify="space-between">
        <IconButton icon={<ChevronLeft size={22} color={colors.text} />} onPress={() => router.back()} accessibilityLabel="Back" />
        {canSeeHealth ? (
          <IconButton icon={<Pencil size={18} color={colors.text} />} onPress={() => router.push({ pathname: '/child/new', params: { id } })} accessibilityLabel="Edit profile" />
        ) : null}
      </Row>

      <Row gap={spacing.lg}>
        <Pressable onPress={() => canSeeHealth && upload.mutate()} accessibilityRole="button" accessibilityLabel="Change profile photo">
          <Avatar name={child.first_name} color={child.color} uri={photo.data} size={88} />
          {canSeeHealth ? (
            <View style={{ position: 'absolute', right: -2, bottom: -2, backgroundColor: colors.surface, borderRadius: 14, padding: 5 }}>
              <Camera size={16} color={colors.text} />
            </View>
          ) : null}
        </Pressable>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="title">{child.first_name}</Text>
          <Text color={colors.textMuted}>
            {[ageLabel(child.date_of_birth), child.date_of_birth ? `born ${formatDay(child.date_of_birth, tz, 'd MMM yyyy')}` : null].filter(Boolean).join(' · ')}
          </Text>
        </Stack>
      </Row>
      <FormError error={upload.error} />

      <Segmented
        value={section}
        onChange={setSection}
        options={[
          { value: 'overview', label: 'Overview' },
          ...(canSeeHealth ? [{ value: 'health' as const, label: 'Health' }] : []),
          { value: 'activities', label: 'Activities' },
          { value: 'milestones', label: 'Milestones' },
        ]}
      />

      {section === 'overview' ? (
        <Stack gap={spacing.md}>
          {nextVaccine ? (
            <Card tone="butter" onPress={() => setSection('health')}>
              <Row gap={spacing.md}>
                <Syringe size={20} color={colors.text} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">Next vaccination: {nextVaccine.vaccine_name}</Text>
                  <Text variant="small" color={colors.textMuted}>
                    Due {formatDay(nextVaccine.next_due_on as string, tz, 'EEEE d MMMM')}
                  </Text>
                </View>
              </Row>
            </Card>
          ) : null}
          {child.important_info ? (
            <Card tone="peach">
              <Text variant="caption" color={colors.textMuted}>
                Important
              </Text>
              <Text>{child.important_info}</Text>
            </Card>
          ) : null}
          <Text variant="heading">Coming up</Text>
          {childEvents.length === 0 ? (
            <Text color={colors.textMuted}>Nothing scheduled for {child.first_name} in the next two months.</Text>
          ) : (
            childEvents.slice(0, 6).map((o) => (
              <EventCard key={o.key} occ={o} timeZone={tz} byId={byId} categories={categories} onPress={() => router.push({ pathname: '/event/[id]', params: { id: o.event.id, at: o.originalStart.toISOString() } })} />
            ))
          )}
          {(milestones.data ?? []).length ? (
            <>
              <Text variant="heading">Recent milestones</Text>
              {(milestones.data ?? []).slice(0, 3).map((m) => (
                <Row key={m.id} gap={spacing.md}>
                  <Star size={16} color={colors.warning} />
                  <Text style={{ flex: 1 }}>{m.title}</Text>
                  <Text variant="small" color={colors.textMuted}>
                    {formatDay(m.occurred_on, tz, 'd MMM yyyy')}
                  </Text>
                </Row>
              ))}
            </>
          ) : null}
        </Stack>
      ) : null}

      {section === 'health' && canSeeHealth ? (
        <Stack gap={spacing.md}>
          <Row gap={spacing.sm}>
            <ShieldCheck size={16} color={colors.textMuted} />
            <Text variant="small" color={colors.textMuted} style={{ flex: 1 }}>
              Only parents can see this. KIDLOG records what you enter and never suggests medical dates.
            </Text>
          </Row>
          <Row gap={spacing.sm}>
            <Button label="Appointment" tone="secondary" icon={<Stethoscope size={16} color={colors.text} />} style={{ flex: 1 }} onPress={() => router.push({ pathname: '/health/appointment', params: { childId: id } })} />
            <Button label="Vaccination" tone="secondary" icon={<Syringe size={16} color={colors.text} />} style={{ flex: 1 }} onPress={() => router.push({ pathname: '/health/vaccination', params: { childId: id } })} />
          </Row>
          {health.isLoading ? (
            <LoadingState />
          ) : health.error ? (
            <ErrorState error={health.error} onRetry={() => health.refetch()} />
          ) : (
            <>
              <Text variant="heading">Vaccinations</Text>
              <Card>
                {(health.data?.vaccinations ?? []).length === 0 ? (
                  <EmptyState compact title="No vaccinations recorded" />
                ) : (
                  (health.data?.vaccinations ?? []).map((v, i) => (
                    <View key={v.id}>
                      {i > 0 ? <Divider /> : null}
                      <Pressable onPress={() => router.push({ pathname: '/health/vaccination', params: { id: v.id, childId: id } })} style={{ paddingVertical: spacing.md, gap: 2 }}>
                        <Text variant="bodyStrong">
                          {v.vaccine_name}
                          {v.dose_number ? ` · dose ${v.dose_number}` : ''}
                        </Text>
                        <Text variant="small" color={colors.textMuted}>
                          {v.administered_on ? `Given ${formatDay(v.administered_on, tz, 'd MMM yyyy')}` : 'Not given yet'}
                          {v.next_due_on ? ` · next due ${formatDay(v.next_due_on, tz, 'd MMM yyyy')}` : ''}
                        </Text>
                      </Pressable>
                    </View>
                  ))
                )}
              </Card>
              <Text variant="heading">Appointments</Text>
              <Card>
                {(health.data?.appointments ?? []).length === 0 ? (
                  <EmptyState compact title="No appointments yet" />
                ) : (
                  (health.data?.appointments ?? []).map((a, i) => (
                    <View key={a.id}>
                      {i > 0 ? <Divider /> : null}
                      <Pressable onPress={() => router.push({ pathname: '/health/appointment', params: { id: a.id } })} style={{ paddingVertical: spacing.md, gap: 2 }}>
                        <Text variant="bodyStrong">{a.reason || a.doctor_name || 'Doctor appointment'}</Text>
                        <Text variant="small" color={colors.textMuted}>
                          {a.event ? `${formatDay(a.event.starts_at, tz, 'EEE d MMM yyyy')} · ${formatTime(a.event.starts_at, tz)}` : ''}
                          {a.facility ? ` · ${a.facility}` : ''}
                        </Text>
                      </Pressable>
                    </View>
                  ))
                )}
              </Card>
            </>
          )}
        </Stack>
      ) : null}

      {section === 'activities' ? (
        <Stack gap={spacing.md}>
          {childEvents.filter((o) => o.isRecurring).length === 0 ? (
            <EmptyState
              title="No regular activities yet"
              message="Add a repeating event for swimming, kindergarten or football and it appears here."
              action={{ label: 'Add activity', onPress: () => router.push('/event/new') }}
            />
          ) : (
            [...new Map(childEvents.filter((o) => o.isRecurring).map((o) => [o.event.id, o])).values()].map((o) => (
              <EventCard key={o.event.id} occ={o} timeZone={tz} byId={byId} categories={categories} onPress={() => router.push({ pathname: '/event/[id]', params: { id: o.event.id, at: o.originalStart.toISOString() } })} />
            ))
          )}
        </Stack>
      ) : null}

      {section === 'milestones' ? <Milestones childId={id} familyId={family.id} tz={tz} canEdit={canSeeHealth} /> : null}
    </Screen>
  );
}

function Milestones({ childId, familyId, tz, canEdit }: { childId: string; familyId: string; tz: string; canEdit: boolean }) {
  const milestones = useMilestones(familyId, childId);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => formatDay(new Date(), tz, 'yyyy-MM-dd'));
  const add = useMutation({
    mutationFn: () => addMilestone(familyId, childId, title.trim(), date, null),
    onSuccess: async () => {
      setTitle('');
      await queryClient.invalidateQueries({ queryKey: qk.milestones(familyId, childId) });
    },
  });
  return (
    <Stack gap={spacing.md}>
      {canEdit ? (
        <Card>
          <Stack gap={spacing.sm}>
            <TextField placeholder="First steps, first word, first day at school…" value={title} onChangeText={setTitle} />
            <Row gap={spacing.sm}>
              <View style={{ flex: 1 }}>
                <TextField value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" maxLength={10} />
              </View>
              <Button label="Add" onPress={() => add.mutate()} loading={add.isPending} disabled={!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date)} />
            </Row>
            <FormError error={add.error} />
          </Stack>
        </Card>
      ) : null}
      {(milestones.data ?? []).length === 0 && !milestones.isLoading ? (
        <EmptyState compact title="No milestones yet" message="Little moments worth remembering go here." />
      ) : (
        (milestones.data ?? []).map((m) => (
          <Card key={m.id}>
            <Row gap={spacing.md}>
              <Star size={18} color={colors.warning} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{m.title}</Text>
                <Text variant="small" color={colors.textMuted}>
                  {formatDay(m.occurred_on, tz, 'd MMMM yyyy')}
                </Text>
              </View>
            </Row>
          </Card>
        ))
      )}
    </Stack>
  );
}
