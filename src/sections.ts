const topics = {
  'eligibility criteria': 'eligibility',
  'benefits': 'benefits',
  'required documents': 'documents',
  'how to apply': 'apply',
} as const;

export type Topic = typeof topics[keyof typeof topics];

export interface Section {
  topic: Topic;
  content: string;
}

// Keep all qualifications and exclusions in the original Markdown. Stop at
// every peer heading, including headings the quick actions don't recognize.
export function readSections(markdown: string): Section[] {
  const sections: Section[] = [];
  for (const part of markdown.split(/^##[ \t]+/m).slice(1)) {
    const newline = part.indexOf('\n');
    if (newline < 0 || !part.slice(newline).trim()) continue;
    const heading = part.slice(0, newline).trim().toLowerCase();
    if (!Object.hasOwn(topics, heading)) continue;
    sections.push({
      topic: topics[heading as keyof typeof topics],
      content: `## ${part.trim()}`,
    });
  }
  return sections;
}
