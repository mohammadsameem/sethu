import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { UI_TRANSLATIONS } from './languages';
import { readSections, type Topic } from './sections';
import { filterSchemes, type Language, type SchemeInfo } from './shared';
import { SchemeSource } from './SchemeSource';
import { useSchemeDetails } from './useSchemes';

const topics: Topic[] = ['eligibility', 'benefits', 'documents', 'apply'];

function optionLabel({ schemeName, region }: SchemeInfo) {
  const code = schemeName.match(/\(([A-Z][A-Z-]{2,})\)/)?.[1];
  const name = code ? `${code} · ${schemeName.split(' (')[0]}` : schemeName;
  return region ? `${name} · ${region}` : name;
}

interface ComparisonProps {
  language: Language;
  schemes: SchemeInfo[];
  first?: SchemeInfo;
}

function Panel({ info, language, topic }: { info: SchemeInfo; language: Language; topic: Topic }) {
  const ui = UI_TRANSLATIONS[language];
  const { scheme, error, retry } = useSchemeDetails(info);
  const section = scheme && readSections(scheme.content).find(item => item.topic === topic);
  return (
    <article lang="en" className="min-w-0 rounded-xl border border-white/10 p-4 [overflow-wrap:anywhere]">
      <h3 className="font-semibold text-amber-200 mb-2">{info.schemeName}</h3>
      <SchemeSource scheme={info} language={language} />
      <div className="text-gray-200 text-sm leading-6 mt-3 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-4 [&_ol]:pl-4 [&_li+li]:mt-2 [&_a]:underline [&_pre]:whitespace-pre-wrap">
        {error ? <button onClick={retry} className="underline">{ui.retry}</button>
          : !scheme ? <p role="status" aria-busy="true">…</p>
          : section ? (
            <ReactMarkdown disallowedElements={['img']}>{section.content.slice(section.content.indexOf('\n') + 1)}</ReactMarkdown>
          ) : <p dir="auto">{ui.unavailable}</p>}
      </div>
    </article>
  );
}

export function SchemeComparison({ language, schemes, first }: ComparisonProps) {
  const ui = UI_TRANSLATIONS[language];
  const [left, setLeft] = useState(first ?? schemes[0]);
  const [right, setRight] = useState(schemes[0].id === left.id ? schemes[1] : schemes[0]);
  const [topic, setTopic] = useState<Topic>('eligibility');
  const [query, setQuery] = useState('');
  const matches = filterSchemes(schemes, query);
  const options = matches.slice(0, 50);
  for (const current of [left, right]) {
    if (!options.some(doc => doc.id === current.id)) options.push(current);
  }

  return (
    <div className="min-h-0 overflow-y-auto">
      <div className="px-4 sm:px-6 pt-4">
        <input type="search" aria-label={ui.search} placeholder={ui.search} value={query}
          onChange={event => setQuery(event.target.value)}
          className="w-full mb-2 text-sm bg-[#191919] border border-white/15 px-3 py-3 rounded-xl" />
        {!matches.length && <p role="status" className="text-xs mb-2">{ui.noResults}</p>}
        <div className="grid sm:grid-cols-2 gap-2" dir="ltr">
          {[left, right].map((scheme, i) => (
            <select key={i} value={scheme.id} aria-label={`${ui.compare} ${i + 1}`} title={scheme.schemeName}
              className="min-w-0 w-full text-ellipsis text-sm bg-[#191919] border border-white/15 px-2 py-3 rounded-xl"
              onChange={event => {
                const next = schemes.find(doc => doc.id === event.target.value);
                if (next) (i === 0 ? setLeft : setRight)(next);
                setQuery('');
              }}>
              {options.map(doc => (
                <option key={doc.id} value={doc.id} disabled={doc.id === (i === 0 ? right : left).id}>
                  {optionLabel(doc)}
                </option>
              ))}
            </select>
          ))}
        </div>
        <div role="group" aria-label={ui.compare} className="flex items-center flex-wrap gap-1.5 mt-4">
          {topics.map(key => (
            <button key={key} aria-pressed={key === topic} onClick={() => setTopic(key)}
              className="rounded-lg bg-white/5 px-3 py-2 text-sm hover:bg-white/10 aria-pressed:bg-amber-200 aria-pressed:text-[#191919]">
              {ui[key]}
            </button>
          ))}
        </div>
        <p className="mt-4 text-gray-400 text-xs">{ui.local}</p>
      </div>
      <div className="p-4 sm:px-6 sm:pb-6 grid sm:grid-cols-2 gap-4" dir="ltr">
        {[left, right].map(info => <Panel key={info.id} info={info} language={language} topic={topic} />)}
      </div>
    </div>
  );
}
