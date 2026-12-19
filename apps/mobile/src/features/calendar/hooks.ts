import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { qk } from '@/lib/query';
import { colors } from '@/theme/tokens';
import { useChildren } from '../children/hooks';
import { useMembers } from '../family/hooks';
import { fetchCategories, fetchEventData, toOccurrences, type EventCategory, type EventData, type EventOccurrence } from './api';

export function useOccurrences(familyId: string, from: Date, to: Date) {
  const fromIso = from.toISOString();
  const toIso = to.toISOString();
  const select = useCallback((data: EventData) => toOccurrences(data, new Date(fromIso), new Date(toIso)), [fromIso, toIso]);
  return useQuery({
    queryKey: qk.events(familyId, fromIso, toIso),
    queryFn: () => fetchEventData(familyId, new Date(fromIso), new Date(toIso)),
    select,
    placeholderData: (prev) => prev,
  });
}

export function useCategories(familyId: string) {
  return useQuery({ queryKey: qk.categories(familyId), queryFn: () => fetchCategories(familyId), staleTime: 5 * 60_000 });
}

export interface Person {
  id: string;
  kind: 'member' | 'child';
  name: string;
  color: string;
}

/** Everyone an event can belong to, with their configured colour. */
export function usePeople(familyId: string) {
  const members = useMembers(familyId);
  const children = useChildren(familyId);
  return useMemo(() => {
    const people: Person[] = [
      ...(members.data ?? []).map((m) => ({ id: m.id, kind: 'member' as const, name: m.display_name || 'Parent', color: m.color })),
      ...(children.data ?? []).map((c) => ({ id: c.id, kind: 'child' as const, name: c.first_name, color: c.color })),
    ];
    const byId = new Map(people.map((p) => [p.id, p]));
    return { people, byId, isLoading: members.isLoading || children.isLoading };
  }, [members.data, children.data, members.isLoading, children.isLoading]);
}

/** Resolves display details for an occurrence: people, colour, category. */
export function describeOccurrence(
  occ: EventOccurrence,
  byId: Map<string, Person>,
  categories: Map<string, EventCategory>,
) {
  const people = occ.event.attendees
    .map((a) => byId.get((a.member_id ?? a.child_id) as string))
    .filter((p): p is Person => Boolean(p));
  const category = occ.event.category_id ? categories.get(occ.event.category_id) : undefined;
  const color = occ.event.color ?? people[0]?.color ?? category?.color ?? colors.sky;
  const title = occ.exception?.title ?? occ.event.title;
  const location = occ.exception?.location ?? occ.event.location;
  return { people, category, color, title, location };
}

export function useCategoryMap(familyId: string) {
  const q = useCategories(familyId);
  return useMemo(() => new Map((q.data ?? []).map((c) => [c.id, c])), [q.data]);
}
