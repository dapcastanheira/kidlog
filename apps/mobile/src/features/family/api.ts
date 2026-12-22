import { Platform } from 'react-native';
import { env } from '@/lib/env';
import type { Enums, Tables } from '@kidlog/shared';
import { supabase } from '@/lib/supabase';

export type Family = Tables<'families'>;
export type FamilyMember = Tables<'family_members'>;
export type FamilyRole = Enums<'family_role'>;

export interface Membership {
  member: FamilyMember;
  family: Family;
}

function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

export async function fetchMemberships(userId: string): Promise<Membership[]> {
  const rows = must(
    await supabase
      .from('family_members')
      .select('*, family:families!inner(*)')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .is('family.deleted_at', null)
      .order('created_at'),
  );
  return rows.map(({ family, ...member }) => ({ member, family: family as Family }));
}

export async function fetchMembers(familyId: string): Promise<FamilyMember[]> {
  return must(
    await supabase
      .from('family_members')
      .select('*')
      .eq('family_id', familyId)
      .is('deleted_at', null)
      .neq('role', 'dashboard')
      .order('created_at'),
  );
}

export async function createFamily(input: { name: string; timezone: string; displayName: string; color: string }) {
  return must(
    await supabase.rpc('create_family', {
      p_name: input.name,
      p_timezone: input.timezone,
      p_display_name: input.displayName,
      p_color: input.color,
    }),
  );
}

export async function createInvitation(familyId: string, email?: string | null) {
  const rows = must(
    await supabase.rpc('create_invitation', { p_family_id: familyId, p_email: email || undefined, p_role: 'parent' }),
  );
  const row = rows[0];
  if (!row) throw new Error('Could not create the invitation');
  return row;
}

export async function previewInvitation(token: string) {
  const rows = must(await supabase.rpc('preview_invitation', { p_token: token }));
  return rows[0] ?? null;
}

export async function acceptInvitation(token: string, displayName: string, color: string) {
  return must(
    await supabase.rpc('accept_invitation', { p_token: token, p_display_name: displayName, p_color: color }),
  );
}

export async function updateMember(memberId: string, patch: { display_name?: string; color?: string }) {
  must(await supabase.from('family_members').update(patch).eq('id', memberId));
}

export async function fetchInvitations(familyId: string) {
  return must(
    await supabase
      .from('family_invitations')
      .select('id, email, role, expires_at, accepted_at, revoked_at, created_at')
      .eq('family_id', familyId)
      .order('created_at', { ascending: false }),
  );
}

export async function revokeInvitation(id: string) {
  must(await supabase.from('family_invitations').update({ revoked_at: new Date().toISOString() }).eq('id', id));
}

/**
 * Builds the link a parent shares. In the browser it points at this site;
 * in the app it uses the public web address when one is configured (so the
 * link works for anyone), otherwise the app's own kidlog:// scheme.
 */
export function invitationLink(token: string): string {
  const base =
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : env.webUrl;
  return base ? `${base}/invite/${token}` : `kidlog://invite/${token}`;
}
