import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { BookOpen, Mic, Send, Square, X } from 'lucide-react';
import { UI_TRANSLATIONS } from './languages';
import { readSections } from './sections';
import { LANGUAGE_CODES, MAX_MESSAGE_LENGTH, type Language } from './shared';
import type { useChat } from './useChat';
import type { useSpeech } from './useSpeech';

interface ComposerProps {
  language: Language;
  chat: ReturnType<typeof useChat>;
  speech: ReturnType<typeof useSpeech>;
  formRef: RefObject<HTMLFormElement | null>;
  onOpen: (source: string) => void;
}

export function Composer({ language, chat, speech, formRef, onOpen }: ComposerProps) {
  const [draft, setDraft] = useState('');
  const textarea = useRef<HTMLTextAreaElement>(null);
  const { isLoading, selected } = chat;
  const ui = UI_TRANSLATIONS[language];

  // Keep typing local to the composer so previous Markdown answers don't
  // have to be rendered again on every keystroke.
  useLayoutEffect(() => {
    const field = textarea.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [draft]);

  function submit() {
    if (isLoading || !draft.trim()) return;
    void chat.send(draft);
    setDraft('');
    textarea.current?.focus();
  }

  return (
    <div className="w-full max-w-3xl mx-auto px-4 pt-3 pb-4 md:pb-6">
      {selected && (
        <div className="mb-2" lang={LANGUAGE_CODES[language]} dir={language === 'Urdu' ? 'rtl' : 'ltr'}>
          <div className="flex items-center gap-1 text-sm text-amber-200">
            <button className="flex min-w-0 items-center gap-2 text-start py-1 hover:underline"
              title={selected.schemeName} onClick={() => onOpen(selected.schemeName)}>
              <BookOpen size={15} className="shrink-0" />
              <span lang="en" dir="ltr" className="truncate">{selected.schemeName}</span>
            </button>
            <button type="button" title={ui.removeScheme} onClick={() => chat.setSelected(undefined)}
              disabled={isLoading} className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-40">
              <X size={15} />
            </button>
          </div>
          {!isLoading && chat.messages.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto py-1">
              {readSections(selected.content).map(section => (
                <button key={section.topic} title={ui.local} onClick={() => chat.showSection(section)}
                  className="rounded-lg bg-white/5 hover:bg-white/10 text-gray-200 px-3 py-2 text-xs whitespace-nowrap">
                  {ui[section.topic]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <form ref={formRef} onReset={() => setDraft('')}
        onSubmit={event => { event.preventDefault(); submit(); }}
        className="flex items-end gap-2 bg-[#2f2f2f] rounded-[24px] px-3 pb-2 pt-3 shadow-lg focus-within:ring-1 focus-within:ring-white/30">
        <button type="button" disabled={isLoading} aria-pressed={speech.isListening} title={ui.voice}
          onClick={() => speech.toggleListen(language, text => void chat.send(text, { voice: true }))}
          className={`p-2 mb-0.5 rounded-full disabled:opacity-40 ${speech.isListening ? 'bg-red-500 text-white animate-pulse' : 'text-gray-400 hover:text-white'}`}>
          <Mic size={20} />
        </button>
        <textarea ref={textarea} value={draft} maxLength={MAX_MESSAGE_LENGTH} dir="auto" rows={1}
          lang={LANGUAGE_CODES[language]} aria-label={ui.placeholder} placeholder={ui.placeholder}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
          className="flex-1 min-w-0 max-h-[22dvh] bg-transparent outline-none placeholder:text-gray-400 resize-none py-1.5 px-1"
        />
        {isLoading ? (
          <button key="stop" type="button" title={ui.stop} aria-label={ui.stop} onClick={chat.cancel}
            className="p-2 mb-1 rounded-full bg-white text-[#212121] hover:bg-gray-200">
            <Square size={15} fill="currentColor" />
          </button>
        ) : (
          <button key="send" type="submit" aria-label={ui.send} disabled={!draft.trim()}
            className="p-1.5 mb-1 rounded-full bg-white text-[#212121] hover:bg-gray-200 disabled:opacity-30 disabled:bg-[#424242] disabled:text-gray-500">
            <Send size={18} />
          </button>
        )}
      </form>
      {draft.length >= MAX_MESSAGE_LENGTH - 100 && (
        <p className="text-right text-xs text-amber-200 mt-2" role="status">{draft.length} / {MAX_MESSAGE_LENGTH}</p>
      )}
      <div lang={LANGUAGE_CODES[language]} dir="auto" className="text-center mt-3 text-xs text-gray-400">
        {ui.disclaimer}
      </div>
    </div>
  );
}
