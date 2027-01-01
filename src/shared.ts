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
