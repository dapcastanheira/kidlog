import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query';
import { fetchChildren, fetchHealth, fetchMilestones, signedPhotoUrl } from './api';

export function useChildren(familyId: string) {
  return useQuery({ queryKey: qk.children(familyId), queryFn: () => fetchChildren(familyId) });
}

export function useChildHealth(familyId: string, childId: string, enabled = true) {
  return useQuery({ queryKey: qk.health(familyId, childId), queryFn: () => fetchHealth(childId), enabled });
}

export function useMilestones(familyId: string, childId: string) {
  return useQuery({ queryKey: qk.milestones(familyId, childId), queryFn: () => fetchMilestones(childId) });
}

export function usePhotoUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ['photo-url', path],
    queryFn: () => signedPhotoUrl(path as string),
    enabled: Boolean(path),
    staleTime: 50 * 60_000,
    gcTime: 55 * 60_000,
  });
}

export function ageLabel(dateOfBirth: string | null): string | null {
  if (!dateOfBirth) return null;
  const dob = new Date(`${dateOfBirth}T00:00:00`);
  const now = new Date();
  let months = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth());
  if (now.getDate() < dob.getDate()) months -= 1;
  if (months < 0) return null;
  if (months < 24) return `${months} month${months === 1 ? '' : 's'}`;
  const years = Math.floor(months / 12);
  return `${years} years`;
}
