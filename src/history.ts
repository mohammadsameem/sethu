import { LANGUAGE_CODES, type Language } from './shared';

export type Message = {
  role: 'user' | 'assistant';
  content: string;
  language?: Language;
  sources?: string[];
  schemeId?: string;
  fromDocument?: boolean;
};

const KEY = 'sethu_chat_messages';

export function isSourceList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(source => typeof source === 'string');
}

export function loadHistory(): Message[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(stored)) return [];
    const messages = stored.filter((msg): msg is Message =>
      (msg?.role === 'user' || msg?.role === 'assistant') && typeof msg.content === 'string' &&
      (msg.language === undefined || (typeof msg.language === 'string' && Object.hasOwn(LANGUAGE_CODES, msg.language))) &&
      (msg.schemeId === undefined || typeof msg.schemeId === 'string') &&
      (msg.fromDocument === undefined || typeof msg.fromDocument === 'boolean') &&
      (msg.sources === undefined || isSourceList(msg.sources)));
    // Older versions persisted a fixed trilingual greeting before every chat.
    if (messages[0]?.role === 'assistant' && messages[0].content.startsWith('Hello! I am Sethu,')) {
      messages.shift();
    }
    return messages;
  } catch {
    return [];
  }
}

export function saveHistory(messages: Message[]) {
  if (messages.length) localStorage.setItem(KEY, JSON.stringify(messages));
  else localStorage.removeItem(KEY);
}
