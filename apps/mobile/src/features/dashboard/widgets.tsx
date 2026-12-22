import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Check, ImageIcon, ShieldCheck, ShoppingBasket } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Avatar, AvatarStack, Text } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { formatTime, relativeDayLabel } from '@/lib/dates';
import { colors, radius, spacing, touch, type as typeScale } from '@/theme/tokens';
import type { EventCategory, EventOccurrence } from '../calendar/api';
import { describeOccurrence, type Person } from '../calendar/hooks';
import type { Child } from '../children/api';
import type { ShoppingItem } from '../shopping/api';
import { taskBucket, type TaskRow } from '../tasks/api';

export interface WallTheme {
  night: boolean;
  canvas: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
}

export function wallTheme(night: boolean): WallTheme {
  return night
    ? { night, canvas: colors.night.canvas, surface: colors.night.surface, text: colors.night.text, muted: colors.night.textMuted, border: colors.night.border }
    : { night, canvas: colors.canvas, surface: colors.surface, text: colors.text, muted: colors.textMuted, border: colors.border };
}

export function Panel({ title, children, theme, flex = 1, right }: { title: string; children: ReactNode; theme: WallTheme; flex?: number; right?: ReactNode }) {
  return (
    <View style={[styles.panel, { backgroundColor: theme.surface, flex }]}>
      <View style={styles.panelHead}>
        <Text style={[typeScale.wallHeading, { color: theme.text }]}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

function Empty({ text, theme }: { text: string; theme: WallTheme }) {
  return <Text style={[typeScale.wallSmall, { color: theme.muted, paddingVertical: spacing.md }]}>{text}</Text>;
}

export function EventList({
  items,
  tz,
  byId,
  categories,
  theme,
  privacy,
  onPress,
  showDay,
  emptyText = 'Nothing scheduled',
  max = 8,
}: {
  items: EventOccurrence[];
  tz: string;
  byId: Map<string, Person>;
  categories: Map<string, EventCategory>;
  theme: WallTheme;
  privacy: boolean;
  onPress: (o: EventOccurrence) => void;
  showDay?: boolean;
  emptyText?: string;
  max?: number;
}) {
  if (items.length === 0) return <Empty text={emptyText} theme={theme} />;
  const now = Date.now();
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
      {items.slice(0, max).map((o) => {
        const d = describeOccurrence(o, byId, categories);
        const past = o.end.getTime() < now;
        const live = o.start.getTime() <= now && o.end.getTime() >= now;
        return (
          <Pressable key={o.key} onPress={() => onPress(o)} style={[styles.eventRow, { opacity: past ? 0.45 : 1, minHeight: touch.wall }]} accessibilityRole="button">
            <View style={[styles.eventStripe, { backgroundColor: d.color }]} />
            <View style={{ width: showDay ? 96 : 76 }}>
              {showDay ? <Text style={[typeScale.wallSmall, { color: theme.muted }]}>{relativeDayLabel(o.start, tz)}</Text> : null}
              <Text style={[typeScale.wallBody, { color: theme.text }]}>{o.event.all_day ? 'All day' : formatTime(o.start, tz)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typeScale.wallBody, { color: theme.text }]} numberOfLines={1}>
                {privacy ? 'Busy' : d.title}
              </Text>
              {live ? <Text style={[typeScale.wallSmall, { color: colors.sageDeep }]}>Happening now</Text> : null}
            </View>
            {o.event.sensitivity === 'health' ? <ShieldCheck size={20} color={theme.muted} /> : null}
            {d.people.length ? <AvatarStack people={d.people} size={36} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function TaskList({
  tasks,
  byId,
  theme,
  onToggle,
  privacy,
  max = 8,
}: {
  tasks: TaskRow[];
  byId: Map<string, Person>;
  theme: WallTheme;
  onToggle: (t: TaskRow) => void;
  privacy: boolean;
  max?: number;
}) {
  const open = tasks.filter((t) => t.status === 'open');
  if (open.length === 0) return <Empty text="All tasks done" theme={theme} />;
  return (
    <ScrollView showsVerticalScrollIndicator={false}>
      {open.slice(0, max).map((t) => {
        const who = t.assignments[0] ? byId.get(t.assignments[0].member_id) : undefined;
        const overdue = taskBucket(t) === 'overdue';
        return (
          <Pressable
            key={t.id}
            onPress={() => onToggle(t)}
            style={[styles.taskRow, { minHeight: touch.wall, borderBottomColor: theme.border }]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: false }}
            accessibilityLabel={`Mark ${t.title} done`}
          >
            <View style={[styles.bigCheck, { borderColor: theme.muted }]} />
            <View style={{ flex: 1 }}>
              <Text style={[typeScale.wallBody, { color: theme.text }]} numberOfLines={1}>
                {privacy ? 'Task' : t.title}
              </Text>
              {overdue ? <Text style={[typeScale.wallSmall, { color: colors.danger }]}>Overdue</Text> : null}
            </View>
            {who ? <Avatar name={who.name} color={who.color} size={38} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function ShoppingWidget({ items, theme, onToggle }: { items: ShoppingItem[]; theme: WallTheme; onToggle: (i: ShoppingItem) => void }) {
  if (items.length === 0) return <Empty text="List is empty. Tap + to add something." theme={theme} />;
  return (
    <ScrollView showsVerticalScrollIndicator={false}>
      {items.map((i) => (
        <Pressable key={i.id} onPress={() => onToggle(i)} style={[styles.taskRow, { minHeight: 56, borderBottomColor: theme.border }]} accessibilityRole="checkbox" accessibilityState={{ checked: i.checked }}>
          <View style={[styles.bigCheck, { borderRadius: 16, borderColor: i.checked ? colors.sageDeep : theme.muted, backgroundColor: i.checked ? colors.sageDeep : 'transparent' }]}>
            {i.checked ? <Check size={18} color={colors.surface} strokeWidth={3} /> : null}
          </View>
          <Text style={[typeScale.wallBody, { color: i.checked ? theme.muted : theme.text, textDecorationLine: i.checked ? 'line-through' : 'none', flex: 1 }]}>{i.title}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function ChildrenWidget({
  children,
  occurrences,
  tz,
  theme,
  privacy,
}: {
  children: Child[];
  occurrences: EventOccurrence[];
  tz: string;
  theme: WallTheme;
  privacy: boolean;
}) {
  if (children.length === 0) return <Empty text="No children added yet" theme={theme} />;
  return (
    <View style={{ gap: spacing.md }}>
      {children.map((c) => {
        const next = occurrences.find((o) => o.end.getTime() > Date.now() && o.event.attendees.some((a) => a.child_id === c.id));
        return (
          <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar name={c.first_name} color={c.color} size={48} />
            <View style={{ flex: 1 }}>
              <Text style={[typeScale.wallBody, { color: theme.text }]}>{c.first_name}</Text>
              <Text style={[typeScale.wallSmall, { color: theme.muted }]} numberOfLines={1}>
                {next ? `${relativeDayLabel(next.start, tz)} ${next.event.all_day ? '' : formatTime(next.start, tz)} · ${privacy ? 'Busy' : (next.exception?.title ?? next.event.title)}` : 'Nothing planned'}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Rotating family photos from the private bucket (signed URLs). */
export function PhotoWidget({ familyId, theme, intervalSeconds = 20 }: { familyId: string; theme: WallTheme; intervalSeconds?: number }) {
  const photos = useQuery({
    queryKey: ['family', familyId, 'photos'],
    queryFn: async () => {
      const { data, error } = await supabase.from('photos').select('id, storage_path, caption').eq('family_id', familyId).eq('show_on_wall', true).is('deleted_at', null).limit(50);
      if (error) throw error;
      const signed = await Promise.all(
        data.map(async (p) => {
          const { data: s } = await supabase.storage.from('family-photos').createSignedUrl(p.storage_path, 3600);
          return s?.signedUrl ? { ...p, url: s.signedUrl } : null;
        }),
      );
      return signed.filter((p): p is NonNullable<typeof p> => Boolean(p));
    },
    staleTime: 50 * 60_000,
  });
  const [index, setIndex] = useState(0);
  const list = photos.data ?? [];
  useEffect(() => {
    if (list.length < 2) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % list.length), intervalSeconds * 1000);
    return () => clearInterval(t);
  }, [list.length, intervalSeconds]);

  const current = list[index % Math.max(list.length, 1)];
  if (!current) {
    return (
      <View style={[styles.photoEmpty, { backgroundColor: theme.night ? colors.night.surface : colors.lavenderTint }]}>
        <View style={[styles.blob, { backgroundColor: colors.peach, top: 40, left: 50 }]} />
        <View style={[styles.blob, { backgroundColor: colors.sky, top: 120, left: 180, width: 160, height: 160 }]} />
        <View style={[styles.blob, { backgroundColor: colors.sage, top: 220, left: 70, width: 110, height: 110 }]} />
        <View style={{ position: 'absolute', left: spacing.xxl, bottom: spacing.xxl, right: spacing.xxl, gap: 4 }}>
          <ImageIcon size={28} color={theme.text} />
          <Text style={[typeScale.wallHeading, { color: theme.text }]}>Family photos</Text>
          <Text style={[typeScale.wallSmall, { color: theme.muted }]}>Photo uploads from the phone app arrive in a coming update.</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, borderRadius: radius.xl, overflow: 'hidden' }}>
      <Image source={{ uri: current.url }} style={{ flex: 1 }} contentFit="cover" transition={1200} />
      {current.caption ? (
        <View style={styles.caption}>
          <Text style={[typeScale.wallSmall, { color: '#fff' }]}>{current.caption}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.xl, padding: spacing.xl, gap: spacing.md, minHeight: 0, overflow: 'hidden' },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  eventStripe: { width: 6, alignSelf: 'stretch', borderRadius: 3 },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  bigCheck: { width: 32, height: 32, borderRadius: radius.sm, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  photoEmpty: { flex: 1, borderRadius: radius.xl, overflow: 'hidden' },
  blob: { position: 'absolute', width: 130, height: 130, borderRadius: 999, opacity: 0.8 },
  caption: { position: 'absolute', left: spacing.lg, bottom: spacing.lg, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
});

export { ShoppingBasket };
