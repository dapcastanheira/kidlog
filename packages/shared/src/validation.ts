import { z } from 'zod';

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Choose a colour');
const uuid = z.uuid();
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

export const familySchema = z.object({
  name: z.string().trim().min(1, 'Give your family a name').max(80),
  displayName: z.string().trim().min(1, 'Tell us your name').max(80),
  color: hexColor,
  timezone: z.string().min(1),
});
export type FamilyInput = z.input<typeof familySchema>;

export const signInSchema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(8, 'At least 8 characters'),
});
export const signUpSchema = signInSchema.extend({
  displayName: z.string().trim().min(1, 'Tell us your name').max(80),
});

export const inviteSchema = z.object({
  email: z.union([z.literal(''), z.email('Enter a valid email address')]).optional(),
});

export const childSchema = z.object({
  firstName: z.string().trim().min(1, 'Name is required').max(60),
  lastName: optionalText(60),
  dateOfBirth: z.iso.date().optional().nullable(),
  gender: optionalText(30),
  notes: optionalText(4000),
  importantInfo: optionalText(4000),
  color: hexColor,
});
export type ChildInput = z.input<typeof childSchema>;

export const REMINDER_PRESETS = [
  { minutes: 0, label: 'At time of event' },
  { minutes: 15, label: '15 minutes before' },
  { minutes: 30, label: '30 minutes before' },
  { minutes: 60, label: '1 hour before' },
  { minutes: 1440, label: '1 day before' },
] as const;

export const recurrenceSchema = z.enum(['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly']);

export const eventSchema = z
  .object({
    title: z.string().trim().min(1, 'Add a title').max(140),
    description: optionalText(4000),
    location: optionalText(300),
    categoryId: uuid.nullable(),
    start: z.date(),
    end: z.date(),
    allDay: z.boolean(),
    recurrence: recurrenceSchema,
    memberIds: z.array(uuid),
    childIds: z.array(uuid),
    reminderMinutes: z.array(z.number().int().min(0).max(40320)).max(5),
  })
  .refine((v) => v.end.getTime() >= v.start.getTime(), {
    path: ['end'],
    message: 'End must be after start',
  });
export type EventInput = z.input<typeof eventSchema>;

export const taskSchema = z.object({
  title: z.string().trim().min(1, 'Add a title').max(140),
  description: optionalText(4000),
  categoryId: uuid.nullable(),
  childId: uuid.nullable(),
  priority: z.enum(['low', 'normal', 'high']),
  dueAt: z.date().nullable(),
  assigneeIds: z.array(uuid),
  recurrence: recurrenceSchema,
  reminderMinutes: z.number().int().min(0).max(40320).nullable(),
});
export type TaskInput = z.input<typeof taskSchema>;

export const medicalAppointmentSchema = z
  .object({
    childId: uuid,
    start: z.date(),
    end: z.date(),
    doctorName: optionalText(120),
    facility: optionalText(120),
    address: optionalText(300),
    reason: optionalText(300),
    notes: optionalText(4000),
    followUpOn: z.iso.date().optional().nullable(),
    reminderMinutes: z.array(z.number().int().min(0).max(40320)).max(5),
  })
  .refine((v) => v.end.getTime() >= v.start.getTime(), { path: ['end'], message: 'End must be after start' });
export type MedicalAppointmentInput = z.input<typeof medicalAppointmentSchema>;

export const vaccinationSchema = z
  .object({
    childId: uuid,
    vaccineName: z.string().trim().min(1, 'Vaccine name is required').max(120),
    doseNumber: z.number().int().min(1).max(20).nullable(),
    administeredOn: z.iso.date().nullable(),
    nextDueOn: z.iso.date().nullable(),
    providerName: optionalText(120),
    notes: optionalText(4000),
    createReminder: z.boolean(),
  })
  .refine((v) => v.administeredOn || v.nextDueOn, {
    path: ['administeredOn'],
    message: 'Add the date given or the next due date',
  });
export type VaccinationInput = z.input<typeof vaccinationSchema>;

export const pairingCodeSchema = z.object({
  code: z.string().regex(/^[0-9]{6}$/, 'Enter the 6-digit code'),
});

export const pinSchema = z.string().regex(/^[0-9]{4,8}$/, 'PIN must be 4 to 8 digits');
