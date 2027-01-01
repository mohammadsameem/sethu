import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronRight, Search, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { UI_TRANSLATIONS } from './languages';
import { filterSchemes, LANGUAGE_CODES, type Language, type Scheme } from './shared';

interface LibraryProps {
  language: Language;
  source?: string;
  onClose: () => void;
}

export function SchemeLibrary({ language, source, onClose }: LibraryProps) {
  const ui = UI_TRANSLATIONS[language];
  const dialog = useRef<HTMLDialogElement>(null);
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(source);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (status !== 'loading') return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/schemes', { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Array.isArray(data?.schemes)) throw new Error();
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

  const active = schemes.find(scheme => scheme.schemeName === selected);
  const results = filterSchemes(schemes, query);

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="library-heading"
      lang={LANGUAGE_CODES[language]} dir={language === 'Urdu' ? 'rtl' : 'ltr'}
      className="m-auto w-[calc(100%-2rem)] max-w-2xl max-h-[88dvh] rounded-2xl border border-white/15 bg-[#262626] text-gray-100 backdrop:bg-black/65 backdrop:backdrop-blur-sm open:flex open:flex-col">
      <header className="flex gap-3 items-center px-5 py-4 border-b border-white/10">
        {selected ? (
          <button onClick={() => setSelected(undefined)} aria-label={ui.browse}
            className="p-2 -ms-2 rounded-lg hover:bg-white/10">
            <ArrowLeft size={20} className="rtl:rotate-180" />
          </button>
        ) : <BookOpen size={20} className="text-amber-300 shrink-0" />}
        <h2 id="library-heading" className="flex-1 text-base font-semibold">{ui.browse}</h2>
        <button onClick={() => dialog.current?.close()} aria-label={ui.close}
          className="p-2 -me-2 rounded-lg hover:bg-white/10"><X size={20} /></button>
      </header>

      {status === 'loading' ? (
        <div className="p-6" role="status" aria-busy="true">…</div>
      ) : status === 'error' ? (
        <div className="p-6" role="alert">
          <p lang="en">Could not load the local documents. Check the Sethu server and scheme files.</p>
          <button className="mt-3 text-amber-200 underline" onClick={() => setStatus('loading')}>{ui.retry}</button>
        </div>
      ) : selected ? (
        <div className="overflow-y-auto px-5 py-5 sm:px-7" tabIndex={0} dir="ltr" lang="en">
          {active ? (
            <article className="text-sm leading-6 text-gray-200 [&>h1]:text-xl [&>h1]:text-white [&>h1]:font-semibold [&>h2]:text-amber-200 [&>h2]:font-semibold [&>h2]:mt-5 [&>h2]:mb-1 [&>ul]:list-disc [&>ul]:pl-5 [&>ol]:list-decimal [&>ol]:pl-5 [&_li]:my-1 [&_a]:underline [overflow-wrap:anywhere]">
              <ReactMarkdown disallowedElements={['img']}>{active.content}</ReactMarkdown>
            </article>
          ) : <p role="status">This document is no longer in the local library.</p>}
        </div>
      ) : (
        <>
          <label className="mx-5 my-4 flex gap-2 items-center bg-[#191919] border border-white/10 focus-within:border-amber-300/60 px-3 py-3 rounded-xl">
            <Search size={17} className="text-gray-400 shrink-0" />
            <input type="search" aria-label={ui.search} value={query} onChange={event => setQuery(event.target.value)}
              placeholder={ui.search} className="text-sm min-w-0 flex-1 outline-none" />
          </label>
          <ul className="overflow-y-auto px-3 pb-3 divide-y divide-white/10" lang="en" dir="ltr">
            {results.map(scheme => (
              <li key={scheme.id}>
                <button className="group flex items-center w-full gap-3 px-3 py-4 text-left text-sm hover:bg-white/5 rounded-lg focus-visible:-outline-offset-2"
                  onClick={() => setSelected(scheme.schemeName)}>
                  <span className="flex-1">{scheme.schemeName}</span>
                  <ChevronRight className="text-gray-400 group-hover:text-white shrink-0" size={17} />
                </button>
              </li>
            ))}
          </ul>
          {results.length === 0 && <p role="status" className="pb-6 px-6 text-sm text-gray-300">{ui.noResults}</p>}
        </>
      )}
      <footer className="text-xs text-gray-400 px-5 py-3 border-t border-white/10">{ui.disclaimer}</footer>
    </dialog>
  );
}
