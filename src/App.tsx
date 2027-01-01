import { useState, useRef, useEffect } from 'react';
import { Volume2, User, AlertCircle, X, Trash2, BookOpen, Bookmark, Columns2, RotateCcw, Square } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { Composer } from './Composer';
import { UI_TRANSLATIONS } from './languages';
import { readSections } from './sections';
import { LANGUAGE_CODES, type Language } from './shared';
import { useChat } from './useChat';
import { useSchemes } from './useSchemes';
import { useSpeech } from './useSpeech';
import { SchemeLibrary, type LibraryView } from './SchemeLibrary';
import { SchemeSource } from './SchemeSource';
import { usePlanner } from './usePlanner';

export default function App() {
  const [library, setLibrary] = useState<{ source?: string; view?: LibraryView } | null>(null);
  const [clearPlan, setClearPlan] = useState(false);
  const [language, setLanguage] = useState<Language>('English');
  const [speechRate, setSpeechRate] = useState(1);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const speech = useSpeech(setToastMessage);
  const catalog = useSchemes();
  const planner = usePlanner();
  const savedCount = catalog.schemes.filter(scheme => planner.savedIds.has(scheme.id)).length;
  const chat = useChat({
    language, byName: catalog.byName, notify: setToastMessage, stopSpeech: speech.stopSpeech,
    readAloud: answer => speech.speak(answer, language, speechRate),
  });
  const { messages, selected, isLoading, failure } = chat;
  const formRef = useRef<HTMLFormElement>(null);
  const lastAnswer = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const clearDialog = useRef<HTMLDialogElement>(null);
  const currentUI = UI_TRANSLATIONS[language];
  const lastMessage = messages.at(-1);

  useEffect(() => {
    if (!messages.length) return;
    const target = lastAnswer.current ?? messagesEndRef.current;
    target?.scrollIntoView({ behavior: 'smooth', block: lastAnswer.current ? 'start' : 'end' });
  }, [messages, isLoading]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  function confirmClearChat() {
    chat.clear();
    formRef.current?.reset();
    setToastMessage(clearPlan && !planner.clear() ? currentUI.saveFailed : null);
    clearDialog.current?.close();
  }

  function openLibrary(source?: string, view?: LibraryView) {
    speech.stopSpeech();
    setLibrary({ source, view });
  }

  function documentLinks(names: string[]) {
    return (
      <ul className="mt-2 space-y-2 text-sm" lang="en" dir="ltr">
        {names.map((name, index) => (
          <li key={index}>
            <button onClick={() => openLibrary(name)} className="inline-flex items-start gap-2 text-left text-gray-300 hover:text-amber-200 underline decoration-white/25 underline-offset-4">
              <BookOpen size={15} className="mt-1 shrink-0" />{name}
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-col h-dvh bg-[#212121] text-gray-100 font-sans selection:bg-gray-700 relative">
      <header className="flex items-center justify-between px-2 min-[360px]:px-4 py-3 bg-[#212121] sticky top-0 z-10">
        <div className="flex items-center gap-2 select-none">
          <img src="/ss.png" alt="Sethu" className="w-8 h-8 rounded-full border border-white/20 object-cover" />
          <span className="hidden min-[440px]:inline font-semibold text-lg">Sethu</span>
        </div>

        <div className="flex items-center gap-1 min-[360px]:gap-2">
          {(messages.length > 0 || selected) && (
            <button onClick={() => openLibrary()} title={currentUI.browse} aria-label={currentUI.browse}
              className="flex items-center gap-2 p-2 rounded-lg bg-[#2f2f2f] text-gray-300 hover:text-white hover:bg-[#383838]">
              <BookOpen size={16} />
              <span className="hidden md:inline text-sm">{currentUI.browse}</span>
            </button>
          )}
          <button
            onClick={() => { setClearPlan(false); clearDialog.current?.showModal(); }}
            className="text-xs font-medium text-gray-400 hover:text-white bg-[#2f2f2f] hover:bg-[#383838] p-2 rounded-lg transition-colors flex items-center justify-center"
            title={currentUI.clear}
          >
            <Trash2 size={16} />
          </button>
          <div className="flex bg-[#2f2f2f] rounded-lg p-1">
            <select
              value={speechRate}
              onChange={(e) => setSpeechRate(Number(e.target.value))}
              className="bg-transparent text-gray-200 outline-none border-none py-1.5 px-2 text-sm cursor-pointer hover:bg-[#383838] rounded-md"
              title={currentUI.speed}
            >
              <option value={0.75} className="bg-[#2f2f2f]">0.75x</option>
              <option value={1} className="bg-[#2f2f2f]">1x</option>
              <option value={1.25} className="bg-[#2f2f2f]">1.25x</option>
              <option value={1.5} className="bg-[#2f2f2f]">1.5x</option>
              <option value={2} className="bg-[#2f2f2f]">2x</option>
            </select>
          </div>
          <div className="flex bg-[#2f2f2f] rounded-lg p-1">
            <select
              value={language}
              aria-label={currentUI.language}
              onChange={(e) => { speech.stopSpeech(); setLanguage(e.target.value as Language); }}
              className="bg-transparent text-gray-200 outline-none border-none py-1.5 px-2 text-sm cursor-pointer hover:bg-[#383838] rounded-md"
            >
              {Object.keys(UI_TRANSLATIONS).map(lang => (
                <option key={lang} value={lang} className="bg-[#2f2f2f] text-gray-200">
                  {lang}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {toastMessage && (
        <div role="status" className="fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-lg w-[90%] bg-[#2a2a2a] border border-amber-500/40 text-amber-200 text-sm px-4 py-3 rounded-xl shadow-2xl flex items-center justify-between gap-3 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle size={18} className="text-amber-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-gray-400 hover:text-white shrink-0 p-1 rounded-md transition-colors"
            title={currentUI.close}
          >
            <X size={16} />
          </button>
        </div>
      )}

      <main className="min-h-0 flex-1 overflow-y-auto w-full flex flex-col items-center">
        {messages.length === 0 && (
          <div lang={LANGUAGE_CODES[language]} dir={language === 'Urdu' ? 'rtl' : 'ltr'} className="flex-1 flex flex-col items-center justify-center w-full max-w-3xl px-4 py-6">
            <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mb-6 overflow-hidden border border-white/20 shadow-lg">
               <img src="/ss.png" alt="Sethu" className="w-full h-full object-cover" />
            </div>
            <h2 className="text-2xl font-medium mb-8 text-center text-white [overflow-wrap:anywhere]">{selected?.schemeName ?? currentUI.greeting}</h2>
            {selected && <p className="text-sm text-amber-200 mb-3">{currentUI.local}</p>}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
              {selected ? readSections(selected.content ?? '').map(section => (
                <button key={section.topic} onClick={() => chat.showSection(section)}
                  className="text-start p-4 rounded-xl border border-white/15 hover:bg-white/5 text-sm">
                  {currentUI[section.topic]}
                </button>
              )) : currentUI.examples.map((q, i) => (
                <button
                  key={i}
                  onClick={() => chat.send(q)}
                  className="text-start p-4 rounded-xl border border-white/10 text-gray-300 hover:bg-[#2f2f2f] transition-colors text-sm"
                >
                  {q}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-center mt-5 gap-x-3 gap-y-1 text-sm font-medium text-amber-200">
              <button onClick={() => openLibrary()} className="flex items-center gap-2 p-2 hover:underline underline-offset-4">
                <BookOpen size={17} />{currentUI.browse}
                {catalog.status === 'ready' && (
                  <span className="text-xs text-gray-300 tabular-nums" dir="ltr">
                    {catalog.schemes.length.toLocaleString(LANGUAGE_CODES[language])}
                  </span>
                )}
              </button>
              {catalog.schemes.length > 1 && (
                <button onClick={() => openLibrary(undefined, 'compare')} className="flex items-center gap-2 p-2 hover:underline underline-offset-4">
                  <Columns2 size={17} />{currentUI.compare}
                </button>
              )}
              {savedCount > 0 && (
                <button onClick={() => openLibrary(undefined, 'saved')} className="flex items-center gap-2 p-2 hover:underline underline-offset-4">
                  <Bookmark size={17} fill="currentColor" />{currentUI.saved} ({savedCount})
                </button>
              )}
            </div>
          </div>
        )}

        <div className="w-full [overflow-wrap:anywhere]" role="log" aria-label="Conversation">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              ref={msg === lastMessage && msg.role === 'assistant' ? lastAnswer : undefined}
              className="w-full px-4 py-6 flex justify-center"
            >
              <div className="w-full max-w-3xl flex gap-4 md:gap-6">
                {msg.role === 'assistant' ? (
                  <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 bg-white text-[#212121] overflow-hidden border border-white/20">
                    <img src="/ss.png" alt="Sethu" className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 ml-auto order-2 bg-[#2f2f2f] text-gray-300">
                    <User size={18} />
                  </div>
                )}

                <div className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} min-w-0 flex-1`}>
                   {msg.role === 'user' ? (
                     <div className="bg-[#2f2f2f] px-5 py-3 rounded-3xl max-w-[85%] text-gray-100 text-[15px]">
                       <p dir="auto" className="whitespace-pre-wrap">{msg.content}</p>
                     </div>
                   ) : (
                     <div className="text-gray-200 text-[15px] leading-7 w-full pt-1">
                        {msg.fromDocument && (
                          <div className="mb-2 space-y-1 text-xs text-amber-200">
                            <p>{currentUI.local}</p>
                            {msg.sources?.length === 1 && catalog.byName.has(msg.sources[0]) && (
                              <SchemeSource scheme={catalog.byName.get(msg.sources[0])} language={language} />
                            )}
                          </div>
                        )}
                        <div dir="auto" lang={msg.language && LANGUAGE_CODES[msg.language]}
                          className="[&>h2]:text-lg [&>h2]:font-semibold [&>h2]:text-white [&>h3]:text-base [&>h3]:font-semibold [&>ul]:list-disc [&>ol]:list-decimal [&>ul]:ps-5 [&>ol]:ps-5 [&>p]:mb-4 [&_a]:underline [&_pre]:whitespace-pre-wrap">
                          <ReactMarkdown disallowedElements={['img']}>{msg.content}</ReactMarkdown>
                        </div>
                        {!!msg.sources?.length && (
                          <details className="mt-3 text-sm text-gray-400">
                            <summary className="cursor-pointer hover:text-white">{currentUI.sources} ({msg.sources.length})</summary>
                            {documentLinks(msg.sources)}
                          </details>
                        )}
                        <div className="flex mt-3">
                          <button
                            onClick={() => speech.speaking === msg ? speech.stopSpeech() : speech.speak(msg, language, speechRate)}
                            className="text-gray-400 hover:text-white transition-colors p-1"
                            title={speech.speaking === msg ? currentUI.stopReading : currentUI.read}
                          >
                            {speech.speaking === msg ? <Square size={16} fill="currentColor" /> : <Volume2 size={16} />}
                          </button>
                        </div>
                     </div>
                   )}
                </div>
              </div>
            </div>
          ))}

          {!isLoading && lastMessage?.role === 'user' && (
            <div className="w-full max-w-3xl mx-auto px-4 pb-4 text-sm">
              {failure && (
                <>
                  <p role="alert" className="text-amber-200 mb-3">{failure.message}</p>
                  {!!failure.matches.length && (
                    <div className="mb-4">
                      <p className="text-gray-400">{currentUI.matches}</p>
                      {documentLinks(failure.matches)}
                    </div>
                  )}
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <button onClick={() => chat.send(lastMessage.content, { retry: lastMessage })}
                  className="flex gap-2 items-center px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15">
                  <RotateCcw size={15} />{currentUI.retry}
                </button>
                <button onClick={() => openLibrary()} className="flex gap-2 items-center px-3 py-2 hover:underline">
                  <BookOpen size={15} />{currentUI.browse}
                </button>
              </div>
            </div>
          )}

          {isLoading && (
            <div className="w-full px-4 py-6 flex justify-center">
              <div className="w-full max-w-3xl flex gap-4 md:gap-6">
                 <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 bg-white text-[#212121] overflow-hidden border border-white/20">
                    <img src="/ss.png" alt="Sethu" className="w-full h-full object-cover" />
                  </div>
                  <div className="flex items-center pt-1.5">
                    <div className="flex space-x-1.5 items-center h-full" role="status">
                       <span className="sr-only">Preparing answer</span>
                       <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                       <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }}></div>
                       <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }}></div>
                    </div>
                  </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </main>

      <Composer chat={chat} speech={speech} language={language} formRef={formRef} onOpen={openLibrary} />

      {library && (
        <SchemeLibrary language={language} catalog={catalog} source={library.source} initialView={library.view}
          planner={planner} onClose={() => setLibrary(null)}
          onSelect={isLoading ? undefined : scheme => {
            chat.setSelected(scheme);
            formRef.current?.querySelector('textarea')?.focus();
          }} />
      )}

      <dialog ref={clearDialog} aria-labelledby="clear-title" lang={LANGUAGE_CODES[language]} dir={language === 'Urdu' ? 'rtl' : 'ltr'}
        className="m-auto bg-[#2f2f2f] text-white rounded-2xl p-6 max-w-sm shadow-2xl border border-white/10 backdrop:bg-black/60 backdrop:backdrop-blur-sm">
        <h3 id="clear-title" className="text-lg font-semibold mb-6">{currentUI.confirm}</h3>
        {planner.plan.length > 0 && (
          <label className="flex gap-3 items-start mb-6 text-gray-200 text-sm cursor-pointer">
            <input type="checkbox" className="shrink-0 mt-0.5 size-4 accent-amber-200" checked={clearPlan}
              onChange={event => setClearPlan(event.target.checked)} />
            {currentUI.clearPlan}
          </label>
        )}
        <div className="flex justify-end gap-3">
          <button
            onClick={() => clearDialog.current?.close()}
            className="px-4 py-2 rounded-lg font-medium text-gray-300 hover:text-white hover:bg-[#383838] transition-colors"
          >
            {currentUI.cancel}
          </button>
          <button
            onClick={confirmClearChat}
            className="px-4 py-2 rounded-lg font-medium text-white bg-red-600 hover:bg-red-700 transition-colors"
          >
            {currentUI.clear}
          </button>
        </div>
      </dialog>
    </div>
  );
}
