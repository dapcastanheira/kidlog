import type { Tables } from '@kidlog/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { qk, queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';

export type ShoppingItem = Tables<'shopping_items'>;

function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

/** What still has to be bought. Ticked items stay in the database but leave the list. */
export async function fetchShopping(familyId: string): Promise<ShoppingItem[]> {
  return must(
    await supabase.from('shopping_items').select('*').eq('family_id', familyId).is('deleted_at', null).eq('checked', false).order('created_at'),
  );
}

export function useAddShoppingItem(familyId: string) {
  return useMutation({
    mutationFn: async (title: string) => must(await supabase.from('shopping_items').insert({ family_id: familyId, title })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.shopping(familyId) }),
  });
}

/** The tablet can't write to the table directly; it adds through a create-only RPC. */
export function useAddShoppingItemFromDisplay(familyId: string) {
  return useMutation({
    // A retry after a lost reply would add the same item twice.
    retry: false,
    mutationFn: async (title: string) => {
      const { error } = await supabase.rpc('dashboard_create_shopping_item', { p_title: title });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.shopping(familyId) }),
  });
}

/** How long a ticked item stays crossed out, so a wrong tap can be undone. */
const UNDO_MS = 5000;
const TOGGLE_KEY = ['toggle-shopping'];

/** The shopping list and its checkbox. A ticked item stays crossed out for a moment, then disappears. */
export function useShoppingList(familyId: string) {
  const key = qk.shopping(familyId);
  const query = useQuery({ queryKey: key, queryFn: () => fetchShopping(familyId) });
  const [ticked, setTicked] = useState<{ item: ShoppingItem; until: number }[]>([]);

  useEffect(() => {
    if (!ticked.length) return;
    const next = Math.min(...ticked.map((t) => t.until));
    const timer = setTimeout(() => setTicked((list) => list.filter((t) => t.until > Date.now())), Math.max(0, next - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [ticked]);

  const forget = (id: string) => setTicked((list) => list.filter((t) => t.item.id !== id));

  const save = useMutation({
    mutationKey: TOGGLE_KEY,
    // One at a time, so a tick and its undo arrive in order.
    scope: { id: 'toggle-shopping' },
    mutationFn: async ({ item, checked }: { item: ShoppingItem; checked: boolean }) =>
      must(await supabase.rpc('set_shopping_item_checked', { p_item_id: item.id, p_checked: checked })),
    onMutate: async ({ item, checked }) => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<ShoppingItem[]>(key, (old) => {
        const others = (old ?? []).filter((i) => i.id !== item.id);
        return checked ? others : [...others, { ...item, checked: false }];
      });
    },
    onError: (_e, { item }) => forget(item.id),
    onSettled: () => {
      // Wait for the last queued tap, or a refetch in between would undo it on screen.
      if (queryClient.isMutating({ mutationKey: TOGGLE_KEY }) === 1) return queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const items = useMemo(() => {
    const crossedOut = new Set(ticked.map((t) => t.item.id));
    return [...(query.data ?? []).filter((i) => !i.checked && !crossedOut.has(i.id)), ...ticked.map((t) => ({ ...t.item, checked: true }))].sort((a, b) =>
      a.created_at.localeCompare(b.created_at),
    );
  }, [query.data, ticked]);

  const toggle = (item: ShoppingItem) => {
    forget(item.id);
    if (!item.checked) setTicked((list) => [...list, { item, until: Date.now() + UNDO_MS }]);
    save.mutate({ item, checked: !item.checked });
  };

  return { items, toggle };
}
