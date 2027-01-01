export const LANGUAGE_CODES = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Bengali: 'bn-IN',
  Telugu: 'te-IN',
  Marathi: 'mr-IN',
  Tamil: 'ta-IN',
  Urdu: 'ur-IN',
  Gujarati: 'gu-IN',
  Kannada: 'kn-IN',
  Malayalam: 'ml-IN',
  Punjabi: 'pa-IN',
  Odia: 'or-IN',
} as const;

export type Language = keyof typeof LANGUAGE_CODES;

export interface Scheme {
  id: string;
  schemeName: string;
  content: string;
}

export function normalizeWords(text: string) {
  return text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

export function filterSchemes(schemes: Scheme[], input: string) {
  const words = normalizeWords(input).split(' ');
  return schemes.filter(scheme => {
    const text = normalizeWords(`${scheme.id} ${scheme.content}`);
    const title = normalizeWords(scheme.schemeName).replaceAll(' ', '');
    return words.every(word => text.includes(word) || title.includes(word));
  });
}

export const MAX_MESSAGE_LENGTH = 2000;
const languages = Object.keys(LANGUAGE_CODES) as Language[];

export function parseLanguage(value: unknown): Language | undefined {
  if (typeof value !== 'string') return;
  const name = value.trim().toLowerCase();
  return languages.find(lang => {
    const code = LANGUAGE_CODES[lang].toLowerCase();
    return lang.toLowerCase() === name || code === name || code.split('-')[0] === name;
  });
}
