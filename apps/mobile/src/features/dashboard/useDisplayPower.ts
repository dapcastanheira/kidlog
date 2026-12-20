import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Brightness from 'expo-brightness';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Platform } from 'react-native';
import { inZone } from '@/lib/dates';
import type { DashboardConfig } from './api';

function minutesOf(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** True when the configured night window covers the current family time. */
export function isNightNow(config: Pick<DashboardConfig, 'theme' | 'night_starts' | 'night_ends'>, timeZone: string, now = new Date()) {
  if (config.theme === 'night') return true;
  if (config.theme === 'day') return false;
  const local = inZone(now, timeZone);
  const m = local.getHours() * 60 + local.getMinutes();
  const start = minutesOf(config.night_starts);
  const end = minutesOf(config.night_ends);
  return start > end ? m >= start || m < end : m >= start && m < end;
}

const OVERRIDE_KEY = 'kidlog.display.dayNightOverride';
/** A manual day/night choice, kept until the schedule itself next flips. */
type Override = { night: boolean; scheduledAtSet: boolean };

/**
 * Always-on behaviour for the wall tablet: stay awake, landscape, no
 * accidental back-navigation, and dim on the night schedule (never pinned at
 * full brightness).
 */
export function useDisplayPower(config: DashboardConfig | null | undefined, timeZone: string) {
  useKeepAwake('kidlog-dashboard');
  const [scheduled, setScheduled] = useState(() => (config ? isNightNow(config, timeZone) : false));
  const [override, setOverride] = useState<Override | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(OVERRIDE_KEY)
      .then((raw) => raw && setOverride(JSON.parse(raw) as Override))
      .catch(() => undefined);
  }, []);

  // When the schedule moves on (evening or morning), the manual choice ends.
  useEffect(() => {
    if (override && override.scheduledAtSet !== scheduled) {
      setOverride(null);
      AsyncStorage.removeItem(OVERRIDE_KEY).catch(() => undefined);
    }
  }, [override, scheduled]);

  const night = override && override.scheduledAtSet === scheduled ? override.night : scheduled;

  const toggleNight = useCallback(() => {
    const next = !night;
    if (next === scheduled) {
      setOverride(null);
      AsyncStorage.removeItem(OVERRIDE_KEY).catch(() => undefined);
    } else {
      const o = { night: next, scheduledAtSet: scheduled };
      setOverride(o);
      AsyncStorage.setItem(OVERRIDE_KEY, JSON.stringify(o)).catch(() => undefined);
    }
  }, [night, scheduled]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => undefined);
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => {
      sub.remove();
      ScreenOrientation.unlockAsync().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (!config) return;
    const tick = () => setScheduled(isNightNow(config, timeZone));
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, [config, timeZone]);

  useEffect(() => {
    if (!config || Platform.OS === 'web') return;
    const level = night ? Number(config.dim_brightness) : Number(config.day_brightness);
    Brightness.setBrightnessAsync(level).catch(() => undefined);
  }, [night, config]);

  return { night, toggleNight, manual: Boolean(override) };
}
