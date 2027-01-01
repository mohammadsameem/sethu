import { Download, RotateCcw } from 'lucide-react';
import { UI_TRANSLATIONS } from './languages';
import { SchemeSource } from './SchemeSource';
import { checklistText, planFor } from './planner';
import type { Language, Scheme } from './shared';
import type { Planner } from './usePlanner';

interface ChecklistProps {
  language: Language;
  scheme: Scheme;
  planner: Planner;
}

export function DocumentChecklist({ language, scheme, planner }: ChecklistProps) {
  const ui = UI_TRANSLATIONS[language];
  const entry = planFor(planner.plan, scheme);
  const { items, checked } = entry;
  const download = checklistText(scheme, planner.plan);

  function toggle(label: string) {
    planner.update({
      ...entry,
      checked: checked.includes(label) ? checked.filter(item => item !== label) : [...checked, label],
    });
  }

  return (
    <section className="px-5 sm:px-7 py-5 overflow-y-auto min-h-0" aria-label={ui.checklist}>
      <h3 className="text-lg font-semibold leading-snug" lang="en" dir="ltr">{scheme.schemeName}</h3>
      <SchemeSource scheme={scheme} language={language} />
      <div className="flex items-center justify-between gap-3 mt-5 text-sm text-amber-200">
        <span>{ui.checklist}</span>
        <span role="status" dir="ltr" className="tabular-nums">{checked.length} / {items.length}</span>
      </div>
      <progress aria-label={ui.checklist} className="block w-full h-2 my-3 appearance-none rounded-full overflow-hidden bg-white/10 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-amber-200 [&::-moz-progress-bar]:bg-amber-200"
        max={items.length} value={checked.length} />
      <div className="divide-y divide-white/10" lang="en" dir="ltr">
        {items.map(item => (
          <label key={item} className="flex items-start gap-3 py-3 cursor-pointer text-sm leading-6 [overflow-wrap:anywhere]">
            <input type="checkbox" checked={checked.includes(item)} onChange={() => toggle(item)}
              className="size-[18px] shrink-0 mt-0.5 cursor-pointer accent-amber-200" />
            <span>{item}</span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-5 text-sm">
        <a download={`sethu-${scheme.id}-checklist.txt`}
          href={`data:text/plain;charset=utf-8,${encodeURIComponent('\uFEFF' + download)}`}
          className="inline-flex gap-2 items-center rounded-xl bg-amber-200 hover:bg-amber-100 px-4 py-3 font-semibold text-[#212121]">
          <Download size={16} className="shrink-0" />{ui.download}
        </a>
        <button disabled={!checked.length} onClick={() => planner.update({ ...entry, checked: [] })}
          className="inline-flex gap-2 items-center px-3 py-3 text-gray-300 hover:text-white disabled:opacity-40">
          <RotateCcw size={15} className="shrink-0" />{ui.resetList}
        </button>
      </div>
    </section>
  );
}
