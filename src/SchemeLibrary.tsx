import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bookmark, BookOpen, ChevronLeft, ChevronRight, Columns2, ListChecks, Search, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { DocumentChecklist } from './DocumentChecklist';
import { SchemeComparison } from './SchemeComparison';
import { SchemeSource } from './SchemeSource';
import { UI_TRANSLATIONS } from './languages';
import { planFor } from './planner';
import { filterSchemes, LANGUAGE_CODES, type Language, type Scheme, type SchemeInfo } from './shared';
import type { Planner } from './usePlanner';
import { useSchemeDetails, type useSchemes } from './useSchemes';

export type LibraryView = 'all' | 'saved' | 'compare';
const PAGE_SIZE = 25;
const selectStyle = 'min-w-0 truncate w-full text-sm bg-[#191919] border border-white/10 px-2 py-2 rounded-lg';

interface LibraryProps {
  language: Language;
  source?: string;
  initialView?: LibraryView;
  onClose: () => void;
  catalog: ReturnType<typeof useSchemes>;
  planner: Planner;
  onSelect?: (scheme: Scheme) => void;
}

const action = 'inline-flex gap-1.5 items-center px-2 sm:px-3 py-2 rounded-lg text-sm text-gray-200 hover:bg-white/10 aria-pressed:bg-amber-200/10 aria-pressed:text-amber-200';

export function SchemeLibrary({ language, source, initialView = 'all', onClose, catalog, planner, onSelect }: LibraryProps) {
  const ui = UI_TRANSLATIONS[language];
  const dialog = useRef<HTMLDialogElement>(null);
  const { schemes, status, retry } = catalog;
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(0);
  const [view, setView] = useState<LibraryView>(initialView);
  const [selected, setSelected] = useState(source);
  const [detail, setDetail] = useState<'summary' | 'checklist' | 'compare'>('summary');

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const listing = selected ? catalog.byName.get(selected) : undefined;
  const details = useSchemeDetails(listing);
  const active = details.scheme;
  const entry = active && planFor(planner.plan, active);
  const saved = schemes.filter(doc => planner.savedIds.has(doc.id));
  const regions = useMemo(() => [...new Set(schemes.map(doc => doc.region).filter(Boolean))].sort(), [schemes]);
  const categories = useMemo(() => [...new Set(schemes.flatMap(doc => doc.categories ?? []))].sort(), [schemes]);
  const results = filterSchemes((view === 'saved' ? saved : schemes).filter(doc =>
    (!region || doc.region === region) && (!category || doc.categories?.includes(category))), query);
  const lastPage = Math.max(0, Math.ceil(results.length / PAGE_SIZE) - 1);
  const start = Math.min(page, lastPage) * PAGE_SIZE;
  const comparing = (selected ? detail === 'compare' : view === 'compare') && schemes.length >= 2;
  const checklist = detail === 'checklist' && active;

  function back() {
    if (detail !== 'summary') setDetail('summary');
    else setSelected(undefined);
  }

  function changeView(next: LibraryView) {
    setView(next);
    setRegion('');
    setCategory('');
    setQuery('');
    setPage(0);
  }

  function bookmark(scheme: SchemeInfo, isSaved: boolean) {
    const label = isSaved ? ui.unsave : ui.saveScheme;
    return (
      <button type="button" title={label} aria-label={`${label} · ${scheme.schemeName}`}
        aria-pressed={isSaved} onClick={() => planner.toggleSaved(scheme)} className={action}>
        <Bookmark size={17} fill={isSaved ? 'currentColor' : 'none'} />
        {selected && <span className="hidden sm:inline">{isSaved ? ui.saved : ui.saveScheme}</span>}
      </button>
    );
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="library-heading"
      lang={LANGUAGE_CODES[language]} dir={language === 'Urdu' ? 'rtl' : 'ltr'}
      className={`m-auto w-[calc(100%-1.5rem)] ${comparing ? 'max-w-4xl' : 'max-w-2xl'} max-h-[90dvh] rounded-2xl border border-white/15 bg-[#262626] text-gray-100 backdrop:bg-black/65 backdrop:backdrop-blur-sm open:flex open:flex-col`}>
      <header className="flex gap-3 items-center px-5 py-3 border-b border-white/10">
        {selected ? (
          <button onClick={back} aria-label={detail === 'summary' ? ui.browse : selected}
            className="p-2 -ms-2 rounded-lg hover:bg-white/10">
            <ArrowLeft size={20} className="rtl:rotate-180" />
          </button>
        ) : <BookOpen size={20} className="text-amber-300 shrink-0" />}
        <h2 id="library-heading" className="flex-1 text-base font-semibold">
          {checklist ? ui.checklist : detail === 'compare' ? ui.compare : ui.browse}
        </h2>
        <button onClick={() => dialog.current?.close()} aria-label={ui.close}
          className="p-2 -me-2 rounded-lg hover:bg-white/10"><X size={20} /></button>
      </header>

      {status === 'ready' && !selected && (
        <div className="flex flex-wrap gap-1 px-3 pt-3">
          <button className={action} aria-pressed={view === 'all'} onClick={() => changeView('all')}>{ui.all}</button>
          <button className={action} aria-pressed={view === 'saved'} onClick={() => changeView('saved')}>
            <Bookmark size={15} />{ui.saved} ({saved.length})
          </button>
          {schemes.length > 1 && (
            <button className={action} aria-pressed={view === 'compare'} onClick={() => changeView('compare')}>
              <Columns2 size={15} />{ui.compare}
            </button>
          )}
        </div>
      )}

      {active && entry && detail === 'summary' && (
        <div className="flex flex-wrap items-center px-3 pt-3 gap-1">
          {bookmark(active, entry.saved)}
          {entry.items.length > 0 && (
            <button onClick={() => setDetail('checklist')} className={action}>
              <ListChecks size={17} />{ui.checklist} <span dir="ltr" className="text-amber-200">{entry.checked.length}/{entry.items.length}</span>
            </button>
          )}
          {!active.directoryOnly && schemes.length > 1 && (
            <button className={action} onClick={() => setDetail('compare')}><Columns2 size={16} />{ui.compare}</button>
          )}
        </div>
      )}

      {status === 'loading' ? (
        <div className="p-6" role="status" aria-busy="true">…</div>
      ) : status === 'error' ? (
        <div className="p-6" role="alert">
          <p lang="en">Could not load the local documents. Check the Sethu server and scheme files.</p>
          <button className="mt-3 text-amber-200 underline" onClick={retry}>{ui.retry}</button>
        </div>
      ) : comparing ? (
        <SchemeComparison language={language} schemes={schemes.filter(doc => !doc.directoryOnly)} first={active} />
      ) : checklist ? (
        <DocumentChecklist language={language} scheme={checklist} planner={planner} />
      ) : selected ? (
        <div className="overflow-y-auto px-5 py-5 sm:px-7" tabIndex={0} dir="ltr" lang="en">
          {listing && (
            <div className="mb-4 space-y-2">
              <SchemeSource scheme={listing} language={language} />
              <p className="text-xs text-gray-300">{[listing.region, listing.agency].filter(Boolean).join(' · ')}</p>
            </div>
          )}
          {!listing ? <p role="status">This document is no longer in the local library.</p>
            : details.error ? <button className={action} onClick={details.retry}>{ui.retry}</button>
            : !active ? <p role="status" aria-busy="true">…</p> : (
              <article className="text-sm leading-6 text-gray-200 [&>h1]:text-xl [&>h1]:text-white [&>h1]:font-semibold [&>h2]:text-amber-200 [&>h2]:font-semibold [&>h2]:mt-5 [&>h2]:mb-1 [&>ul]:list-disc [&>ul]:pl-5 [&>ol]:list-decimal [&>ol]:pl-5 [&_li]:my-1 [&_a]:underline [&_pre]:whitespace-pre-wrap [overflow-wrap:anywhere]">
                <ReactMarkdown disallowedElements={['img']}>{active.content}</ReactMarkdown>
                {active.directoryOnly && <p className="mt-3" dir="auto">{ui.unavailable}</p>}
              </article>
            )}
        </div>
      ) : (
        <>
          <label className="mx-5 my-3 flex gap-2 items-center bg-[#191919] border border-white/10 focus-within:border-amber-300/60 px-3 py-3 rounded-xl">
            <Search size={17} className="text-gray-400 shrink-0" />
            <input type="search" aria-label={ui.search} value={query} onChange={event => { setQuery(event.target.value); setPage(0); }}
              placeholder={ui.search} className="text-sm min-w-0 flex-1 outline-none" />
          </label>
          <div className="mx-5 grid grid-cols-2 gap-2 pb-2">
            <select aria-label={ui.regions} className={selectStyle} value={region}
              onChange={event => { setRegion(event.target.value); setPage(0); }}>
              <option value="">{ui.regions}</option>
              {regions.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
            <select aria-label={ui.categories} className={selectStyle} value={category}
              onChange={event => { setCategory(event.target.value); setPage(0); }}>
              <option value="">{ui.categories}</option>
              {categories.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
          <ul key={JSON.stringify([view, query, region, category, start])} className="overflow-y-auto px-3 pb-3 divide-y divide-white/10">
            {results.slice(start, start + PAGE_SIZE).map(scheme => {
              const progress = planner.plan.find(item => item.id === scheme.id);
              return (
                <li key={scheme.id} className="flex gap-1 items-center">
                  <button className="group flex flex-1 items-center min-w-0 gap-2 px-2 py-4 text-start text-sm hover:bg-white/5 rounded-lg focus-visible:-outline-offset-2"
                    onClick={() => setSelected(scheme.schemeName)}>
                    <span className="flex-1 min-w-0 [overflow-wrap:anywhere]" lang="en" dir="ltr">
                      <span>{scheme.schemeName}</span>
                      <span className="block text-xs text-gray-400 mt-1">
                        {[scheme.region, scheme.categories?.[0]].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {!!progress?.checked.length && (
                      <span className="text-xs text-amber-200 inline-flex gap-1 items-center" dir="ltr">
                        <ListChecks size={14} />{progress.checked.length}
                      </span>
                    )}
                    <ChevronRight className="text-gray-400 group-hover:text-white shrink-0 rtl:rotate-180" size={16} />
                  </button>
                  {bookmark(scheme, !!progress?.saved)}
                </li>
              );
            })}
          </ul>
          {results.length === 0 && (
            <p role="status" className="pb-6 px-6 text-sm text-gray-300">
              {view === 'saved' && !saved.length ? ui.noSaved : ui.noResults}
            </p>
          )}
        </>
      )}
      <footer className="flex flex-col gap-2 text-xs px-5 py-3 border-t border-white/10 empty:hidden">
        {status === 'ready' && !selected && !comparing && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <SchemeSource language={language} />
            {results.length > 0 && (
              <div className="flex items-center gap-1">
                <button aria-label={ui.previous} className="p-2 disabled:opacity-30 hover:bg-white/10 rounded-lg"
                  disabled={start === 0} onClick={() => setPage(start / PAGE_SIZE - 1)}>
                  <ChevronLeft size={17} className="rtl:rotate-180" />
                </button>
                <span role="status" dir="ltr" className="tabular-nums">
                  {start + 1}–{Math.min(results.length, start + PAGE_SIZE)} / {results.length.toLocaleString('en-IN')}
                </span>
                <button aria-label={ui.next} className="p-2 disabled:opacity-30 hover:bg-white/10 rounded-lg"
                  disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
                  <ChevronRight size={17} className="rtl:rotate-180" />
                </button>
              </div>
            )}
          </div>
        )}
        {active && !active.directoryOnly && detail === 'summary' && onSelect && (
          <button className="w-full rounded-xl px-4 py-3 text-sm font-semibold text-[#212121] bg-amber-200 hover:bg-amber-100"
            onClick={() => { dialog.current?.close(); onSelect(active); }}>
            {ui.ask}
          </button>
        )}
        {planner.storageError ? <p role="alert" className="text-amber-200">{ui.saveFailed}</p>
          : planner.plan.length > 0 && <p className="text-gray-300">{ui.device}</p>}
      </footer>
    </dialog>
  );
}
