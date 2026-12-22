import { Baby, CalendarPlus, CheckSquare, Stethoscope, Syringe, type LucideIcon } from 'lucide-react-native';
import { colors } from '@/theme/tokens';

export type AddKind = 'event' | 'task' | 'appointment' | 'vaccination' | 'child';

/** What the plus button offers, shared by the phones and the family display. */
export const ADD_ACTIONS: { kind: AddKind; label: string; hint: string; icon: LucideIcon; tint: string }[] = [
  { kind: 'event', label: 'Event', hint: 'Activity, school, family', icon: CalendarPlus, tint: colors.skyTint },
  { kind: 'task', label: 'Task', hint: 'Something to get done', icon: CheckSquare, tint: colors.sageTint },
  { kind: 'appointment', label: 'Doctor appointment', hint: 'Shows on the calendar, details stay private', icon: Stethoscope, tint: colors.peachTint },
  { kind: 'vaccination', label: 'Vaccination', hint: 'Record a dose or set a reminder', icon: Syringe, tint: colors.butterTint },
  { kind: 'child', label: 'Child', hint: 'Add a child profile', icon: Baby, tint: colors.lavenderTint },
];
