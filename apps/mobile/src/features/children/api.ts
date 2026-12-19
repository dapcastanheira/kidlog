import type { Tables } from '@kidlog/shared';
import { supabase } from '@/lib/supabase';

export type Child = Tables<'children'>;
export type Milestone = Tables<'child_milestones'>;
export type Vaccination = Tables<'vaccinations'>;
export type MedicalAppointment = Tables<'medical_appointments'> & {
  event: Pick<Tables<'events'>, 'id' | 'starts_at' | 'ends_at' | 'timezone'> | null;
};

function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

export async function fetchChildren(familyId: string): Promise<Child[]> {
  return must(
    await supabase.from('children').select('*').eq('family_id', familyId).is('deleted_at', null).order('date_of_birth', { ascending: true, nullsFirst: false }),
  );
}

export interface ChildFields {
  first_name: string;
  last_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  notes: string | null;
  important_info: string | null;
  color: string;
}

export async function createChild(familyId: string, fields: ChildFields): Promise<Child> {
  return must(await supabase.from('children').insert({ family_id: familyId, ...fields }).select('*').single());
}

export async function updateChild(childId: string, fields: Partial<ChildFields> & { photo_path?: string | null }) {
  must(await supabase.from('children').update(fields).eq('id', childId));
}

export async function fetchMilestones(childId: string): Promise<Milestone[]> {
  return must(
    await supabase.from('child_milestones').select('*').eq('child_id', childId).is('deleted_at', null).order('occurred_on', { ascending: false }),
  );
}

export async function addMilestone(familyId: string, childId: string, title: string, occurredOn: string, notes: string | null) {
  must(await supabase.from('child_milestones').insert({ family_id: familyId, child_id: childId, title, occurred_on: occurredOn, notes }));
}

export async function fetchHealth(childId: string): Promise<{ appointments: MedicalAppointment[]; vaccinations: Vaccination[] }> {
  const [appointments, vaccinations] = await Promise.all([
    supabase
      .from('medical_appointments')
      .select('*, event:events(id, starts_at, ends_at, timezone)')
      .eq('child_id', childId)
      .is('deleted_at', null),
    supabase.from('vaccinations').select('*').eq('child_id', childId).is('deleted_at', null),
  ]);
  const appts = must(appointments) as MedicalAppointment[];
  appts.sort((a, b) => (b.event?.starts_at ?? '').localeCompare(a.event?.starts_at ?? ''));
  const vaccs = must(vaccinations);
  vaccs.sort((a, b) => (b.administered_on ?? b.next_due_on ?? '').localeCompare(a.administered_on ?? a.next_due_on ?? ''));
  return { appointments: appts, vaccinations: vaccs };
}

/** Uploads a profile photo to the private avatars bucket under the family. */
export async function uploadChildPhoto(familyId: string, childId: string, uri: string, mimeType = 'image/jpeg') {
  const ext = mimeType.split('/')[1] ?? 'jpg';
  const path = `${familyId}/children/${childId}-${Date.now()}.${ext}`;
  const body = await (await fetch(uri)).arrayBuffer();
  must(await supabase.storage.from('avatars').upload(path, body, { contentType: mimeType, upsert: true }));
  await updateChild(childId, { photo_path: path });
  return path;
}

/** Short-lived signed URL (1 hour) for a private photo. */
export async function signedPhotoUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('avatars').createSignedUrl(path, 3600);
  if (error) return null;
  return data.signedUrl;
}
