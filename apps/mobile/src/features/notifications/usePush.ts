import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { enablePush, getPushStatus, type PushStatus } from './push';

/** Whether this device gets notifications, and the action that turns them on. */
export function usePushStatus() {
  const [status, setStatus] = useState<PushStatus | null>(null);

  useEffect(() => {
    const refresh = () => void getPushStatus().then(setStatus);
    refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, []);

  const enable = useMutation({ mutationFn: enablePush, onSuccess: setStatus, networkMode: 'always' });
  const turnOn = useCallback(() => enable.mutate(), [enable]);
  return { status, turnOn, turningOn: enable.isPending, error: enable.error };
}
