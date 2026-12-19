import type { Tables } from '@kidlog/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { qk, queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';

export type ShoppingItem = Tables<'shopping_items'>;

function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

export async function fetchShopping(familyId: string): Promise<ShoppingItem[]> {
  const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
  return must(
    await supabase
      .from('shopping_items')
      .select('*')
      .eq('family_id', familyId)
      .is('deleted_at', null)
      .or(`checked.eq.false,checked_at.gte.${since}`)
      .order('checked')
      .order('created_at'),
  );
}

export function useShopping(familyId: string) {
  return useQuery({ queryKey: qk.shopping(familyId), queryFn: () => fetchShopping(familyId) });
}

export function useAddShoppingItem(familyId: string) {
  return useMutation({
    mutationFn: async (title: string) => must(await supabase.from('shopping_items').insert({ family_id: familyId, title })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.shopping(familyId) }),
  });
}

export function useToggleShoppingItem(familyId: string) {
  return useMutation({
    mutationFn: async ({ id, checked }: { id: string; checked: boolean }) =>
      must(await supabase.rpc('set_shopping_item_checked', { p_item_id: id, p_checked: checked })),
    onMutate: async ({ id, checked }) => {
      const key = qk.shopping(familyId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ShoppingItem[]>(key);
      queryClient.setQueryData<ShoppingItem[]>(key, (old) => old?.map((i) => (i.id === id ? { ...i, checked } : i)));
      return { previous };
    },
    onError: (_e, _v, ctx) => ctx?.previous && queryClient.setQueryData(qk.shopping(familyId), ctx.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: qk.shopping(familyId) }),
  });
}
