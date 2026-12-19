import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { qk } from '@/lib/query';
import { useFamilyStore } from '@/stores/family';
import { useAuth } from '../auth/AuthProvider';
import { fetchMembers, fetchMemberships, type Membership } from './api';

export function useMemberships() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: qk.memberships(userId),
    queryFn: () => fetchMemberships(userId as string),
    enabled: Boolean(userId),
  });
}

/** The family the user is currently looking at (first one by default). */
export function useActiveMembership(): {
  membership: Membership | null;
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
} {
  const query = useMemberships();
  const selectedId = useFamilyStore((s) => s.activeFamilyId);
  const membership = useMemo(() => {
    const list = query.data ?? [];
    return list.find((m) => m.family.id === selectedId) ?? list[0] ?? null;
  }, [query.data, selectedId]);
  return { membership, isLoading: query.isLoading, error: query.error, refetch: query.refetch };
}

/** Use inside screens that are only reachable with a family. */
export function useFamily(): Membership {
  const { membership } = useActiveMembership();
  if (!membership) throw new Error('useFamily used outside a family context');
  return membership;
}

export function useMembers(familyId: string) {
  return useQuery({ queryKey: qk.members(familyId), queryFn: () => fetchMembers(familyId) });
}

export function isParentRole(role: string | undefined) {
  return role === 'admin' || role === 'parent';
}
