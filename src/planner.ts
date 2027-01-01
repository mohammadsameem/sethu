import { readSections } from './sections';
import { datasetUrl, licenseUrl, officialUrl, snapshotDate, type Scheme } from './shared';

export interface PlanEntry {
  id: string;
  saved: boolean;
  checked: string[];
}

export type Plan = PlanEntry[];

export function parsePlan(raw: string | null): Plan {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const entries = new Map<string, PlanEntry>();
    for (const item of value) {
      if (!item || typeof item.id !== 'string' || !item.id || typeof item.saved !== 'boolean' ||
        !Array.isArray(item.checked) || !item.checked.every((label: unknown) => typeof label === 'string')) continue;
      entries.set(item.id, { id: item.id, saved: item.saved, checked: [...new Set<string>(item.checked)] });
    }
    return [...entries.values()];
  } catch {
    return [];
  }
}

// Keep the original document labels, including alternatives and conditions.
// Unsupported section formats remain available in the full scheme summary.
export function documentItems(scheme: Scheme): string[] {
  const section = readSections(scheme.content).find(section => section.topic === 'documents');
  if (!section) return [];
  const lines = section.content.split(/\r?\n/).slice(1);
  const items: string[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const match = line.match(/^ {0,3}(?:[-*+]|\d+[.)])\s+(.+)$/);
    if (match) items.push(match[1].trim());
    else if (items.length && /^\s+/.test(line)) items[items.length - 1] += ' ' + line.trim();
    else return []; // Never silently drop a qualification outside the list.
  }
  return [...new Set(items)];
}

export function planFor(plan: Plan, scheme: Scheme) {
  const entry = plan.find(item => item.id === scheme.id);
  const items = documentItems(scheme);
  // Match text rather than position so a reordered list preserves progress
  // and a changed requirement is never silently marked as ready.
  const checked = items.filter(label => entry?.checked.includes(label));
  return { id: scheme.id, saved: entry?.saved ?? false, checked, items };
}

export function updatePlan(plan: Plan, entry: PlanEntry): Plan {
  const rest = plan.filter(item => item.id !== entry.id);
  if (!entry.saved && !entry.checked.length) return rest;
  return [...rest, { id: entry.id, saved: entry.saved, checked: entry.checked }];
}

export function checklistText(scheme: Scheme, plan: Plan): string {
  const { items, checked } = planFor(plan, scheme);
  const apply = readSections(scheme.content).find(section => section.topic === 'apply');
  return [
    scheme.schemeName,
    '',
    `Required documents (${checked.length}/${items.length})`,
    ...items.map(label => `[${checked.includes(label) ? 'x' : ' '}] ${label}`),
    ...(apply ? ['', apply.content.replace(/^##\s+/, '').replace(/\*\*/g, '')] : []),
    ...(scheme.slug ? ['', `myScheme · ${officialUrl(scheme.slug)}`] : []),
    ...(scheme.slug && !scheme.localSummary ? [
      `Adapted from SmartDuke Technologies (${snapshotDate}) · ${datasetUrl}`,
      `CC BY 4.0 · ${licenseUrl}`,
    ] : []),
    '',
  ].join('\n').replace(/\r?\n/g, '\r\n');
}
