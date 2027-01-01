import { useEffect, useRef, useState } from 'react';
import { isSourceList, loadHistory, saveHistory, type Message } from './history';
import { UI_TRANSLATIONS } from './languages';
import type { Section } from './sections';
import { MAX_MESSAGE_LENGTH, type Language, type SchemeInfo } from './shared';
import { useSchemeDetails } from './useSchemes';

type Failure = { message: string; matches: string[] };

interface ChatOptions {
  language: Language;
  byName: Map<string, SchemeInfo>;
  notify: (notice: string) => void;
  stopSpeech: () => void;
  readAloud: (answer: Message) => void;
}

export function useChat({ language, byName, notify, stopSpeech, readAloud }: ChatOptions) {
  const [messages, setMessages] = useState<Message[]>(loadHistory);
  const [selectionOrName, setSelected] = useState<SchemeInfo | string>();
  const selection = typeof selectionOrName === 'string' ? byName.get(selectionOrName) : selectionOrName;
  const { scheme } = useSchemeDetails(selection);
  const selected = scheme ?? selection;
  const [isLoading, setIsLoading] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      saveHistory(messages);
    } catch {
      notify('Could not update saved chat history. Check your browser storage settings.');
    }
  }, [messages, notify]);

  useEffect(() => () => request.current?.abort(), []);

  function selectSingleMatch(titles: string[]) {
    setSelected(titles.length === 1 ? titles[0] : undefined);
  }

  async function send(text: string, { voice = false, retry }: { voice?: boolean; retry?: Message } = {}) {
    const message = text.trim();
    if (!message || request.current) return;
    if (message.length > MAX_MESSAGE_LENGTH) {
      notify(`Please limit your question to ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }

    stopSpeech();
    const controller = new AbortController();
    request.current = controller;
    setFailure(null);
    const schemeId = retry ? retry.schemeId : selected?.id;
    if (!retry) {
      setMessages(prev => [...prev, { role: 'user', content: message, language, schemeId }]);
    }
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, language, schemeId }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (controller.signal.aborted) return;

      if (response.ok && typeof data?.answer === 'string' && data.answer.trim()) {
        const sources = isSourceList(data.sources) ? data.sources : [];
        const answer: Message = { role: 'assistant', content: data.answer, language, sources };
        setMessages(prev => [...prev, answer]);
        selectSingleMatch(sources);
        if (voice) readAloud(answer);
      } else {
        const error = typeof data?.error === 'string' ? data.error : 'Could not answer. Please try again.';
        const matches = isSourceList(data?.matches) ? data.matches : [];
        if (matches.length) selectSingleMatch(matches);
        setFailure({ message: error, matches });
      }
    } catch {
      if (!controller.signal.aborted) {
        setFailure({ message: 'Could not reach Sethu. Check that the local server is running.', matches: [] });
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setIsLoading(false);
      }
    }
  }

  function showSection(section: Section) {
    if (!selected || request.current) return;
    stopSpeech();
    setFailure(null);
    const label = UI_TRANSLATIONS[language][section.topic];
    setMessages(prev => [
      ...prev,
      { role: 'user', language, content: `${label} · ${selected.schemeName}` },
      { role: 'assistant', language: 'English', content: section.content, sources: [selected.schemeName], fromDocument: true },
    ]);
  }

  function cancel() {
    request.current?.abort();
    request.current = null;
    stopSpeech();
    setIsLoading(false);
    setFailure(null);
  }

  function clear() {
    cancel();
    setSelected(undefined);
    setMessages([]);
  }

  return { messages, isLoading, failure, selected, setSelected, showSection, send, cancel, clear };
}
