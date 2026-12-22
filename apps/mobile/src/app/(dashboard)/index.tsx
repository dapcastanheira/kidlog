import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CloudOff, LayoutGrid, Lock, Image as ImageIcon, Maximize, Minimize, Moon, Plus, Sun, Users, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AvatarStack, Button, LoadingState, Text } from '@/components/ui';
import type { EventOccurrence } from '@/features/calendar/api';
import { describeOccurrence, useCategories, useCategoryMap, useOccurrences, usePeople } from '@/features/calendar/hooks';
import { useChildren } from '@/features/children/hooks';
import { fetchOwnDevice, MODE_LABELS, verifyPin, type DashboardMode, type DashboardWidget } from '@/features/dashboard/api';
import { AddEventSheet } from '@/features/dashboard/AddEventSheet';
import { CalendarPanel, calendarRange, type CalendarView } from '@/features/dashboard/CalendarPanel';
import { PeopleBoard } from '@/features/dashboard/PeopleBoard';
import { useFullscreen } from '@/features/dashboard/useFullscreen';
import { useDisplayPower } from '@/features/dashboard/useDisplayPower';
import { ChildrenWidget, EventList, Panel, PhotoWidget, ShoppingWidget, TaskList, wallTheme, type WallTheme } from '@/features/dashboard/widgets';
import { useFamily } from '@/features/family/hooks';
import { useShopping, useToggleShoppingItem } from '@/features/shopping/api';
import { useTasks, useToggleTask } from '@/features/tasks/hooks';
import { addDaysIn, formatDay, formatTime, greeting, inZone, startOfDayIn, startOfWeekIn } from '@/lib/dates';
import { qk } from '@/lib/query';
import { useConnection } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import { colors, radius, spacing, touch, type as typeScale } from '@/theme/tokens';

/** The tablet's own views: the three saved display modes plus the People lists. */
type DisplayMode = DashboardMode | 'people';
const DISPLAY_LABELS: Record<DisplayMode, string> = { ...MODE_LABELS, people: 'People' };

function useNow(intervalMs = 15_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export default function Dashboard() {
  const { family, member } = useFamily();
  const tz = family.timezone;
  const device = useQuery({ queryKey: qk.dashboardConfig(family.id, member.id), queryFn: () => fetchOwnDevice(member.id) });
  const config = device.data?.config ?? null;
  const { night, toggleNight } = useDisplayPower(config, tz);
  const theme = wallTheme(night);
  const now = useNow();

  const [mode, setMode] = useState<DisplayMode>('overview');
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (config?.mode) setMode(config.mode);
  }, [config?.mode]);

  // Data, all shared with the phones through the same queries.
  const todayStart = startOfDayIn(now, tz);
  const dayKey = todayStart.toISOString();
  const range = useMemo(() => {
    const weekStart = startOfWeekIn(new Date(dayKey), tz);
    return { from: weekStart < new Date(dayKey) ? weekStart : new Date(dayKey), to: addDaysIn(new Date(dayKey), 14, tz), weekStart };
  }, [dayKey, tz]);
  const occ = useOccurrences(family.id, range.from, range.to);

  // Calendar Focus: browse weeks or months. null = follow today.
  const [calView, setCalView] = useState<CalendarView>('week');
  const [calAnchor, setCalAnchor] = useState<Date | null>(null);
  const calDay = calAnchor ?? new Date(dayKey);
  const calRange = useMemo(() => calendarRange(calView, calDay, tz), [calView, calDay.getTime(), tz]);
  const calIsCurrent = useMemo(() => {
    const current = calendarRange(calView, new Date(dayKey), tz);
    return current.from.getTime() === calRange.from.getTime();
  }, [calView, dayKey, tz, calRange.from]);
  const calOcc = useOccurrences(family.id, calRange.from, calRange.to);
  const peopleTo = useMemo(() => addDaysIn(new Date(dayKey), 45, tz), [dayKey, tz]);
  const peopleOcc = useOccurrences(family.id, new Date(dayKey), peopleTo);
  const tasks = useTasks(family.id);
  const toggleTask = useToggleTask(family.id);
  const shopping = useShopping(family.id);
  const toggleShopping = useToggleShoppingItem(family.id);
  const children = useChildren(family.id);
  const { people, byId } = usePeople(family.id);
  const categories = useCategoryMap(family.id);
  const categoryList = useCategories(family.id);

  const visibleMembers = config?.visible_member_ids ?? [];
  const visibleChildren = config?.visible_child_ids ?? [];
  const filterVisible = useCallback(
    (list: EventOccurrence[]) => {
      if (!visibleMembers.length && !visibleChildren.length) return list;
      return list.filter((o) => o.event.attendees.length === 0 || o.event.attendees.some((a) => (a.member_id && visibleMembers.includes(a.member_id)) || (a.child_id && visibleChildren.includes(a.child_id))));
    },
    [visibleMembers, visibleChildren],
  );
  const allOcc = useMemo(() => filterVisible(occ.data ?? []), [occ.data, filterVisible]);
  const calendarOcc = useMemo(() => filterVisible(calOcc.data ?? []), [calOcc.data, filterVisible]);
  const peopleList = useMemo(
    () =>
      !visibleMembers.length && !visibleChildren.length
        ? people
        : people.filter((p) => (p.kind === 'member' ? visibleMembers.includes(p.id) : visibleChildren.includes(p.id))),
    [people, visibleMembers, visibleChildren],
  );

  const tomorrow = addDaysIn(todayStart, 1, tz);
  const today = allOcc.filter((o) => o.start < tomorrow && o.end >= todayStart);
  const upcoming = allOcc.filter((o) => o.start >= tomorrow);
  const appointments = allOcc.filter(
    (o) => o.end.getTime() > now.getTime() && (o.event.sensitivity === 'health' || Boolean(o.event.category_id && categories.get(o.event.category_id)?.is_health)),
  );
  const reminders = allOcc.filter((o) => o.end.getTime() > now.getTime() && o.event.reminders.length > 0).slice(0, 4);

  const privacy = Boolean(config?.privacy_mode);
  const [selected, setSelected] = useState<EventOccurrence | null>(null);
  const [lockOpen, setLockOpen] = useState(false);

  // Screensaver after inactivity.
  const [sleeping, setSleeping] = useState(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // After 5 minutes untouched, the calendar returns to the current week.
  const browseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetIdle = useCallback(() => {
    setSleeping(false);
    if (idleTimer.current) clearTimeout(idleTimer.current);
    const minutes = config?.screensaver_after_minutes;
    if (minutes) idleTimer.current = setTimeout(() => setSleeping(true), minutes * 60_000);
    if (browseTimer.current) clearTimeout(browseTimer.current);
    browseTimer.current = setTimeout(() => {
      setCalAnchor(null);
      setCalView('week');
    }, 5 * 60_000);
  }, [config?.screensaver_after_minutes]);
  useEffect(() => {
    resetIdle();
    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      if (browseTimer.current) clearTimeout(browseTimer.current);
    };
  }, [resetIdle]);

  if (device.isLoading && !device.data) return <LoadingState label="Starting the family display…" />;

  const widgetsFor = (m: DashboardMode): DashboardWidget[] =>
    (config?.widgets ?? []).filter((w) => w.mode === m && w.enabled).sort((a, b) => a.position - b.position);

  const flexOf = (w: DashboardWidget) => (w.size === 'large' ? 1.6 : w.size === 'medium' ? 1.15 : 0.8);

  const renderWidget = (w: DashboardWidget) => {
    const flex = flexOf(w);
    const common = { theme, flex };
    switch (w.widget_key) {
      case 'today':
        return (
          <Panel key={w.id} title="Today" {...common}>
            <EventList items={today} tz={tz} byId={byId} categories={categories} theme={theme} privacy={privacy} onPress={setSelected} emptyText="A free day. Nothing scheduled." />
          </Panel>
        );
      case 'upcoming':
        return (
          <Panel key={w.id} title="Coming up" {...common}>
            <EventList items={upcoming} tz={tz} byId={byId} categories={categories} theme={theme} privacy={privacy} onPress={setSelected} showDay max={6} />
          </Panel>
        );
      case 'appointments':
        return (
          <Panel key={w.id} title="Appointments" {...common}>
            <EventList items={appointments} tz={tz} byId={byId} categories={categories} theme={theme} privacy={privacy} onPress={setSelected} showDay max={5} emptyText="No upcoming appointments" />
          </Panel>
        );
      case 'tasks':
        return (
          <Panel key={w.id} title="Tasks" {...common}>
            <TaskList tasks={tasks.data ?? []} byId={byId} theme={theme} privacy={privacy} onToggle={(t) => toggleTask.mutate({ id: t.id, completed: true })} />
          </Panel>
        );
      case 'children':
        return (
          <Panel key={w.id} title="Children" {...common}>
            <ChildrenWidget children={children.data ?? []} occurrences={allOcc} tz={tz} theme={theme} privacy={privacy} />
          </Panel>
        );
      case 'reminders':
        return (
          <Panel key={w.id} title="Reminders" {...common}>
            <EventList items={reminders} tz={tz} byId={byId} categories={categories} theme={theme} privacy={privacy} onPress={setSelected} showDay max={4} emptyText="No reminders" />
          </Panel>
        );
      case 'shopping':
        return (
          <Panel key={w.id} title="Shopping" {...common}>
            <ShoppingWidget items={shopping.data ?? []} theme={theme} onToggle={(i) => toggleShopping.mutate({ id: i.id, checked: !i.checked })} />
          </Panel>
        );
      case 'photos':
        return (
          <View key={w.id} style={{ flex }}>
            <PhotoWidget familyId={family.id} theme={theme} intervalSeconds={config?.photo_interval_seconds ?? 20} />
          </View>
        );
      case 'week':
        return (
          <View key={w.id} style={[styles.weekPanel, { backgroundColor: theme.surface, flex: 3 }]}>
            <CalendarPanel
              view={calView}
              onView={setCalView}
              anchor={calDay}
              onAnchor={setCalAnchor}
              isCurrent={calIsCurrent}
              onToday={() => setCalAnchor(null)}
              occurrences={privacy ? calendarOcc.map((o) => ({ ...o, event: { ...o.event, title: 'Busy' }, exception: o.exception ? { ...o.exception, title: null } : undefined })) : calendarOcc}
              tz={tz}
              byId={byId}
              categories={categories}
              onPressEvent={setSelected}
              theme={theme}
              night={night}
            />
          </View>
        );
      default:
        return null;
    }
  };

  const widgets = mode === 'people' ? [] : widgetsFor(mode);
  const [first, ...rest] = widgets;
  const colA = rest.filter((_, i) => i % 2 === 0);
  const colB = rest.filter((_, i) => i % 2 === 1);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.canvas }} edges={['top', 'bottom', 'left', 'right']} onTouchStart={resetIdle}>
      <StatusBar hidden />
      <Header theme={theme} now={now} tz={tz} familyName={family.name} mode={mode} onMode={setMode} onLock={() => setLockOpen(true)} onAdd={() => setAdding(true)} onToggleNight={toggleNight} />

      <View style={styles.body}>
        {mode === 'people' ? (
          <PeopleBoard
            people={peopleList}
            occurrences={filterVisible(peopleOcc.data ?? [])}
            tz={tz}
            byId={byId}
            categories={categories}
            privacy={privacy}
            onPressEvent={setSelected}
            theme={theme}
          />
        ) : mode === 'calendar' ? (
          <View style={styles.row}>
            {widgets.filter((w) => w.widget_key === 'week').map(renderWidget)}
            <View style={[styles.col, { flex: 1.1 }]}>{widgets.filter((w) => w.widget_key !== 'week').map(renderWidget)}</View>
          </View>
        ) : widgets.length === 0 ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={[typeScale.wallBody, { color: theme.muted }]}>No widgets are switched on for {DISPLAY_LABELS[mode]}. Parents can turn them on in Settings.</Text>
          </View>
        ) : (
          <View style={styles.row}>
            {first ? <View style={[styles.col, { flex: flexOf(first) }]}>{renderWidget({ ...first, size: 'medium' })}</View> : null}
            {colA.length ? <View style={[styles.col, { flex: 1 }]}>{colA.map(renderWidget)}</View> : null}
            {colB.length ? <View style={[styles.col, { flex: 1 }]}>{colB.map(renderWidget)}</View> : null}
          </View>
        )}
      </View>

      <AddEventSheet open={adding} onClose={() => setAdding(false)} familyId={family.id} tz={tz} people={people} categories={categoryList.data ?? []} />
      <EventSheet occ={selected} onClose={() => setSelected(null)} tz={tz} byId={byId} categories={categories} privacy={privacy} />
      <LockSheet open={lockOpen} pinEnabled={Boolean(config?.pin_enabled)} onClose={() => setLockOpen(false)} />
      {sleeping ? <Screensaver now={now} tz={tz} onWake={resetIdle} familyId={family.id} /> : null}
    </SafeAreaView>
  );
}

function Header({
  theme,
  now,
  tz,
  familyName,
  mode,
  onMode,
  onLock,
  onAdd,
  onToggleNight,
}: {
  theme: WallTheme;
  now: Date;
  tz: string;
  familyName: string;
  mode: DisplayMode;
  onMode: (m: DisplayMode) => void;
  onLock: () => void;
  onAdd: () => void;
  onToggleNight: () => void;
}) {
  const fullscreen = useFullscreen();
  const online = useConnection((s) => s.online);
  const realtime = useConnection((s) => s.realtime);
  const offline = !online || realtime === 'offline';
  const modes: { key: DisplayMode; label: string; icon: typeof LayoutGrid }[] = [
    { key: 'overview', label: 'Overview', icon: LayoutGrid },
    { key: 'calendar', label: 'Calendar', icon: CalendarDays },
    { key: 'people', label: 'People', icon: Users },
    { key: 'wall', label: 'Wall', icon: ImageIcon },
  ];
  return (
    <View style={styles.header}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xl, flex: 1, minWidth: 0, marginRight: spacing.md }}>
        <Text style={[typeScale.wallClock, { color: theme.text }]}>{formatTime(now, tz)}</Text>
        <View style={{ paddingBottom: 12, flexShrink: 1, minWidth: 0 }}>
          <Text style={[typeScale.wallTitle, { color: theme.text }]} numberOfLines={1}>
            {formatDay(now, tz, 'EEE d MMM')}
          </Text>
          <Text style={[typeScale.wallBody, { color: theme.muted }]} numberOfLines={1}>
            {greeting(tz, now)}, {familyName}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        {offline ? (
          <View style={styles.offline} accessibilityLiveRegion="polite">
            <CloudOff size={20} color={colors.text} />
            <Text style={[typeScale.wallSmall, { color: colors.text }]}>{online ? 'Reconnecting' : 'Offline'}</Text>
          </View>
        ) : null}
        <Pressable onPress={onAdd} style={[styles.addBtn, theme.night && { backgroundColor: colors.sage }]} accessibilityRole="button" accessibilityLabel="Add an event">
          <Plus size={28} color={theme.night ? colors.text : colors.canvas} />
        </Pressable>
        <View style={[styles.modeBar, { backgroundColor: theme.surface }]}>
          {modes.map((m) => {
            const active = m.key === mode;
            const Icon = m.icon;
            return (
              <Pressable
                key={m.key}
                onPress={() => onMode(m.key)}
                style={[styles.modeBtn, active && { backgroundColor: colors.sage }]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={DISPLAY_LABELS[m.key]}
              >
                <Icon size={22} color={active ? colors.text : theme.muted} />
                <Text style={[typeScale.wallSmall, { color: active ? colors.text : theme.muted }]}>{m.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={[styles.tools, { backgroundColor: theme.surface }]}>
          <Pressable
            onPress={onToggleNight}
            style={styles.toolBtn}
            accessibilityRole="switch"
            accessibilityState={{ checked: theme.night }}
            accessibilityLabel={theme.night ? 'Switch to day mode' : 'Switch to night mode'}
          >
            {theme.night ? <Sun size={24} color={theme.text} /> : <Moon size={22} color={theme.muted} />}
          </Pressable>
          {fullscreen.supported ? (
            <Pressable onPress={fullscreen.toggle} style={styles.toolBtn} accessibilityRole="button" accessibilityLabel={fullscreen.active ? 'Exit full screen' : 'Full screen'}>
              {fullscreen.active ? <Minimize size={22} color={theme.muted} /> : <Maximize size={22} color={theme.muted} />}
            </Pressable>
          ) : null}
          <Pressable onLongPress={onLock} delayLongPress={800} style={styles.toolBtn} accessibilityLabel="Display settings, press and hold">
            <Lock size={20} color={theme.muted} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function EventSheet({
  occ,
  onClose,
  tz,
  byId,
  categories,
  privacy,
}: {
  occ: EventOccurrence | null;
  onClose: () => void;
  tz: string;
  byId: ReturnType<typeof usePeople>['byId'];
  categories: ReturnType<typeof useCategoryMap>;
  privacy: boolean;
}) {
  if (!occ) return null;
  const d = describeOccurrence(occ, byId, categories);
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose} supportedOrientations={['landscape', 'portrait']}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg }}>
            <View style={{ width: 10, alignSelf: 'stretch', borderRadius: 5, backgroundColor: d.color }} />
            <View style={{ flex: 1, gap: spacing.sm }}>
              <Text style={typeScale.wallTitle}>{privacy ? 'Busy' : d.title}</Text>
              <Text style={typeScale.wallBody}>
                {formatDay(occ.start, tz)} · {occ.event.all_day ? 'All day' : `${formatTime(occ.start, tz)} to ${formatTime(occ.end, tz)}`}
              </Text>
              {d.location && !privacy ? <Text style={[typeScale.wallBody, { color: colors.textMuted }]}>{d.location}</Text> : null}
              {d.category ? <Text style={[typeScale.wallSmall, { color: colors.textMuted }]}>{d.category.name}</Text> : null}
              {occ.event.sensitivity === 'health' ? (
                <Text style={[typeScale.wallSmall, { color: colors.textMuted }]}>Details are private. Open KIDLOG on a parent's phone to see them.</Text>
              ) : null}
              {d.people.length ? <AvatarStack people={d.people} size={44} /> : null}
            </View>
            <Pressable onPress={onClose} style={styles.close} accessibilityLabel="Close">
              <X size={26} color={colors.text} />
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function LockSheet({ open, pinEnabled, onClose }: { open: boolean; pinEnabled: boolean; onClose: () => void }) {
  const [pin, setPin] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!open) {
      setPin('');
      setUnlocked(false);
      setError(null);
    } else if (!pinEnabled) {
      setUnlocked(true);
    }
  }, [open, pinEnabled]);

  const press = async (digit: string) => {
    const next = (pin + digit).slice(0, 8);
    setPin(next);
    setError(null);
    if (next.length >= 4) {
      setChecking(true);
      try {
        if (await verifyPin(next)) setUnlocked(true);
        else if (next.length === 8) {
          setError('Wrong PIN');
          setPin('');
        }
      } catch {
        setError('Could not check the PIN. Are you online?');
      } finally {
        setChecking(false);
      }
    }
  };

  if (!open) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose} supportedOrientations={['landscape', 'portrait']}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { width: 520 }]} onPress={() => undefined}>
          {unlocked ? (
            <View style={{ gap: spacing.lg }}>
              <Text style={typeScale.wallTitle}>Display options</Text>
              <Text style={[typeScale.wallSmall, { color: colors.textMuted }]}>Change widgets, night mode and the PIN from a parent's phone in Settings, Family display.</Text>
              <Button label="Unpair this display" tone="danger" size="lg" onPress={() => supabase.auth.signOut()} />
              <Button label="Close" tone="secondary" size="lg" onPress={onClose} />
            </View>
          ) : (
            <View style={{ gap: spacing.lg, alignItems: 'center' }}>
              <Text style={typeScale.wallHeading}>Enter PIN</Text>
              <Text style={[typeScale.wallTitle, { letterSpacing: 12 }]}>{'•'.repeat(pin.length) || ' '}</Text>
              {error ? <Text style={[typeScale.wallSmall, { color: colors.danger }]}>{error}</Text> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: 300, gap: spacing.md, justifyContent: 'center' }}>
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((k) => (
                  <Pressable
                    key={k}
                    disabled={checking}
                    onPress={() => (k === 'C' ? setPin('') : k === '⌫' ? setPin(pin.slice(0, -1)) : press(k))}
                    style={({ pressed }) => [styles.key, pressed && { backgroundColor: colors.sageTint }]}
                    accessibilityLabel={k === '⌫' ? 'Delete' : k === 'C' ? 'Clear' : k}
                  >
                    <Text style={typeScale.wallHeading}>{k}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Screensaver({ now, tz, onWake, familyId }: { now: Date; tz: string; onWake: () => void; familyId: string }) {
  const local = inZone(now, tz);
  return (
    <Animated.View entering={FadeIn.duration(800)} exiting={FadeOut} style={[StyleSheet.absoluteFill, { backgroundColor: '#0E1110' }]}>
      <Pressable style={{ flex: 1 }} onPress={onWake} accessibilityLabel="Wake the display">
        <View style={{ flex: 1, opacity: 0.55, padding: spacing.huge }}>
          <PhotoWidget familyId={familyId} theme={wallTheme(true)} intervalSeconds={30} />
        </View>
        <View style={{ position: 'absolute', left: spacing.huge * 1.5, bottom: spacing.huge * 1.5, transform: [{ translateX: (local.getMinutes() % 10) * 3 }] }}>
          <Text style={[typeScale.wallClock, { color: colors.night.text }]}>{formatTime(now, tz)}</Text>
          <Text style={[typeScale.wallBody, { color: colors.night.textMuted }]}>{formatDay(now, tz)}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xxxl, paddingTop: spacing.lg, paddingBottom: spacing.md },
  body: { flex: 1, paddingHorizontal: spacing.xxl, paddingBottom: spacing.xxl },
  row: { flex: 1, flexDirection: 'row', gap: spacing.lg },
  col: { gap: spacing.lg },
  weekPanel: { borderRadius: radius.xl, padding: spacing.lg },
  modeBar: { flexDirection: 'row', borderRadius: radius.pill, padding: 6, gap: 4 },
  modeBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, minHeight: touch.wall - 8, borderRadius: radius.pill },
  addBtn: { width: touch.wall, height: touch.wall, borderRadius: touch.wall / 2, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  tools: { flexDirection: 'row', borderRadius: radius.pill, padding: 6, gap: 2 },
  toolBtn: { width: touch.wall - 8, height: touch.wall - 8, borderRadius: (touch.wall - 8) / 2, alignItems: 'center', justifyContent: 'center' },
  lockBtn: { width: touch.wall, height: touch.wall, borderRadius: touch.wall / 2, alignItems: 'center', justifyContent: 'center' },
  offline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.butter, paddingHorizontal: spacing.lg, height: 48, borderRadius: radius.pill },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
  sheet: { backgroundColor: colors.canvas, borderRadius: radius.xl, padding: spacing.xxxl, width: 640, maxWidth: '90%' },
  close: { width: touch.wall, height: touch.wall, borderRadius: touch.wall / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  key: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
