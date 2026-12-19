import { rruleFromFrequency, type RecurrenceFrequency, type Tables } from '@kidlog/shared';
import { supabase } from '@/lib/supabase';

export type TaskRow = Tables<'tasks'> & { assignments: Pick<Tables<'task_assignments'>, 'id' | 'member_id'>[] };
export type TaskCategory = Tables<'task_categories'>;

function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

export async function fetchTasks(familyId: string): Promise<TaskRow[]> {
  // Open tasks plus anything completed in the last 14 days.
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  return must(
    await supabase
      .from('tasks')
      .select('*, assignments:task_assignments(id, member_id)')
      .eq('family_id', familyId)
      .is('deleted_at', null)
      .or(`status.eq.open,completed_at.gte.${since}`)
      .order('due_at', { ascending: true, nullsFirst: false }),
  ) as TaskRow[];
}

export async function fetchTaskCategories(familyId: string): Promise<TaskCategory[]> {
  return must(await supabase.from('task_categories').select('*').eq('family_id', familyId).is('deleted_at', null).order('sort_order'));
}

export interface SaveTaskInput {
  familyId: string;
  title: string;
  description: string | null;
  categoryId: string | null;
  childId: string | null;
  priority: 'low' | 'normal' | 'high';
  dueAt: Date | null;
  assigneeIds: string[];
  recurrence: RecurrenceFrequency;
  timezone: string;
  reminderMinutes: number | null;
}

export async function saveTask(input: SaveTaskInput, taskId?: string): Promise<string> {
  const fields = {
    title: input.title,
    description: input.description,
    category_id: input.categoryId,
    child_id: input.childId,
    priority: input.priority,
    due_at: input.dueAt?.toISOString() ?? null,
    rrule: input.dueAt ? rruleFromFrequency(input.recurrence, input.dueAt, input.timezone) : null,
    reminder_minutes_before: input.reminderMinutes,
  };
  let id = taskId;
  if (id) {
    must(await supabase.from('tasks').update(fields).eq('id', id));
    must(await supabase.from('task_assignments').delete().eq('task_id', id));
  } else {
    id = must(await supabase.from('tasks').insert({ family_id: input.familyId, ...fields }).select('id').single()).id;
  }
  const savedId = id as string;
  if (input.assigneeIds.length) {
    must(
      await supabase
        .from('task_assignments')
        .insert(input.assigneeIds.map((member_id) => ({ family_id: input.familyId, task_id: savedId, member_id }))),
    );
  }
  return savedId;
}

export async function setTaskCompleted(taskId: string, completed: boolean) {
  return must(await supabase.rpc('set_task_completed', { p_task_id: taskId, p_completed: completed }));
}

export async function reassignTask(familyId: string, taskId: string, memberId: string | null) {
  must(await supabase.from('task_assignments').delete().eq('task_id', taskId));
  if (memberId) must(await supabase.from('task_assignments').insert({ family_id: familyId, task_id: taskId, member_id: memberId }));
}

export async function deleteTask(taskId: string) {
  must(await supabase.from('tasks').update({ deleted_at: new Date().toISOString() }).eq('id', taskId));
}

export type TaskBucket = 'overdue' | 'today' | 'upcoming' | 'someday' | 'done';

export function taskBucket(task: Pick<TaskRow, 'status' | 'due_at'>, now = new Date()): TaskBucket {
  if (task.status === 'done') return 'done';
  if (!task.due_at) return 'someday';
  const due = new Date(task.due_at);
  if (due.getTime() < now.getTime()) {
    // Due earlier today but not yet past midnight counts as today if the time
    // was midnight (date-only tasks).
    return 'overdue';
  }
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  return due.getTime() <= endOfToday.getTime() ? 'today' : 'upcoming';
}
