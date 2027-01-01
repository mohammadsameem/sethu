import { useEffect, useState } from 'react';
import type { Scheme } from './shared';

function isScheme(value: unknown): value is Scheme {
  if (!value || typeof value !== 'object') return false;
  return 'id' in value && typeof value.id === 'string' &&
    'schemeName' in value && typeof value.schemeName === 'string' &&
    'content' in value && typeof value.content === 'string';
}

// Share the same local summaries between the browser, follow-ups and quick answers.
export function useSchemes() {
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    if (status !== 'loading') return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/schemes', { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Array.isArray(data?.schemes) || !data.schemes.every(isScheme)) throw new Error();
        if (controller.signal.aborted) return;
        setSchemes(data.schemes);
        setStatus('ready');
      } catch {
        if (!controller.signal.aborted) setStatus('error');
      }
    }
    void load();
    return () => controller.abort();
  }, [status]);

  return { schemes, status, retry: () => setStatus('loading') };
}
