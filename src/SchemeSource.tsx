import { ExternalLink } from 'lucide-react';
import { UI_TRANSLATIONS } from './languages';
import { datasetUrl, licenseUrl, officialUrl, snapshotDate, type Language, type SchemeInfo } from './shared';

const dateLabel = new Date(snapshotDate).toLocaleDateString('en-GB', {
  timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric',
});

export function SchemeSource({ scheme, language }: { scheme?: SchemeInfo; language: Language }) {
  if (scheme && !scheme.slug) return null;
  const url = scheme?.slug ? officialUrl(scheme.slug) : 'https://www.myscheme.gov.in/search';
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-400">
      <a href={url} target="_blank" rel="noreferrer" dir="auto"
        className="inline-flex items-center gap-1 text-amber-200 hover:underline">
        {scheme ? UI_TRANSLATIONS[language].portal : 'myScheme'}<ExternalLink size={12} />
      </a>
      {!scheme?.localSummary && (
        <span lang="en" dir="ltr">
          <time dateTime={snapshotDate}>{dateLabel}</time> ·{' '}
          <a className="hover:underline" href={datasetUrl} target="_blank" rel="noreferrer">SmartDuke</a> ·{' '}
          <a className="hover:underline" href={licenseUrl} target="_blank" rel="noreferrer">CC BY 4.0</a>
        </span>
      )}
    </div>
  );
}
