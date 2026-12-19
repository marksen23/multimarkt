import { useRef, useState } from 'react';
import { copyText } from '../../lib/clipboard';

export type CopyState = 'idle' | 'copied' | 'error';

export function useCopy() {
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copy = async (text: string) => {
    if (timer.current) clearTimeout(timer.current);
    try {
      await copyText(text);
      setState('copied');
    } catch {
      setState('error');
    }
    timer.current = setTimeout(() => setState('idle'), 1800);
  };
  return { state, copy };
}
