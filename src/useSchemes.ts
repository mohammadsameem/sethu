import { useEffect, useMemo, useState } from 'react';
import type { Scheme, SchemeInfo } from './shared';

function isListing(value: unknown): value is SchemeInfo {
  if (!value || typeof value !== 'object') return false;
  return 'id' in value && typeof value.id === 'string' &&
    'schemeName' in value && typeof value.schemeName === 'string' &&
    (!('content' in value) || typeof value.content === 'string');
}

// Share the same local summaries between the browser, follow-ups and quick answers.
export function useSchemes() {
  const [schemes, setSchemes] = useState<SchemeInfo[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    if (status !== 'loading') return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/schemes?view=index', { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Array.isArray(data?.schemes) || !data.schemes.every(isListing)) throw new Error();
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

  const byName = useMemo(() => new Map(schemes.map(doc => [doc.schemeName, doc])), [schemes]);
  return { schemes, byName, status, retry: () => setStatus('loading') };
}

export function useSchemeDetails(info?: SchemeInfo) {
  const [loaded, setLoaded] = useState<Scheme>();
  const [failed, setFailed] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const scheme = info?.content !== undefined ? info as Scheme : loaded?.id === info?.id ? loaded : undefined;

  useEffect(() => {
    if (!info || scheme) return;
    const controller = new AbortController();
    setFailed(undefined);
    async function load(id: string) {
      try {
        const response = await fetch(`/api/schemes/${encodeURIComponent(id)}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { scheme: doc } = await response.json();
        if (!isListing(doc) || doc.id !== id || typeof doc.content !== 'string') throw new Error();
        if (!controller.signal.aborted) setLoaded({ ...doc, content: doc.content });
      } catch {
        if (!controller.signal.aborted) setFailed(id);
      }
    }
    void load(info.id);
    return () => controller.abort();
  }, [info, scheme, attempt]);

  return { scheme, error: !!info && failed === info.id, retry: () => setAttempt(n => n + 1) };
}
