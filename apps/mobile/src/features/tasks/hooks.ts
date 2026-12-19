import { useMutation, useQuery } from '@tanstack/react-query';
import { qk, queryClient } from '@/lib/query';
import { fetchTaskCategories, fetchTasks, setTaskCompleted, type TaskRow } from './api';

export function useTasks(familyId: string) {
  return useQuery({ queryKey: qk.tasks(familyId), queryFn: () => fetchTasks(familyId) });
}

export function useTaskCategories(familyId: string) {
  return useQuery({ queryKey: qk.taskCategories(familyId), queryFn: () => fetchTaskCategories(familyId), staleTime: 5 * 60_000 });
}

/** Optimistic tick-off: the checkbox responds instantly, rolls back on error. */
export function useToggleTask(familyId: string) {
  return useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) => setTaskCompleted(id, completed),
    onMutate: async ({ id, completed }) => {
      const key = qk.tasks(familyId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<TaskRow[]>(key);
      queryClient.setQueryData<TaskRow[]>(key, (old) =>
        old?.map((t) =>
          t.id === id ? { ...t, status: completed ? 'done' : 'open', completed_at: completed ? new Date().toISOString() : null } : t,
        ),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(qk.tasks(familyId), ctx.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: qk.tasks(familyId) }),
  });
}
