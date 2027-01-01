import { useState, useRef, useEffect } from 'react';
import { Mic, Send, Volume2, User, AlertCircle, X, Trash2, BookOpen, RotateCcw, Square } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { isSourceList, loadHistory, saveHistory, type Message } from './history';
import { UI_TRANSLATIONS } from './languages';
import { LANGUAGE_CODES, MAX_MESSAGE_LENGTH, type Language } from './shared';
import { useSpeech } from './useSpeech';
import { SchemeLibrary } from './SchemeLibrary';

export default function App() {
  const [messages, setMessages] = useState<Message[]>(loadHistory);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [failure, setFailure] = useState<{ message: string; matches: string[] } | null>(null);
  const [library, setLibrary] = useState<{ source?: string } | null>(null);
  const [language, setLanguage] = useState<Language>('English');
  const [speechRate, setSpeechRate] = useState(1);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const { isListening, toggleListen, speak, stopSpeech } = useSpeech(setToastMessage);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const clearDialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const currentUI = UI_TRANSLATIONS[language];
  const lastMessage = messages.at(-1);

  useEffect(() => {
    if (messages.length) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    try {
      saveHistory(messages);
    } catch {
      setToastMessage('Could not update saved chat history. Check your browser storage settings.');
    }
  }, [messages]);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  async function handleSend(text: string, { readAloud = false, retry = false } = {}) {
    const message = text.trim();
    if (!message || request.current) return;
    if (message.length > MAX_MESSAGE_LENGTH) {
      setToastMessage(`Please limit your question to ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }

    stopSpeech();
    const controller = new AbortController();
    request.current = controller;
    setFailure(null);
    if (!retry) {
      setMessages(prev => [...prev, { role: 'user', content: message, language }]);
      setInput('');
    }
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, language }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (controller.signal.aborted) return;

      if (response.ok && typeof data?.answer === 'string' && data.answer.trim()) {
        const sources = isSourceList(data.sources) ? data.sources : [];
        setMessages(prev => [...prev, { role: 'assistant', content: data.answer, language, sources }]);
        if (readAloud) speak(data.answer, language, speechRate);
      } else {
        const error = typeof data?.error === 'string' ? data.error : 'Could not answer. Please try again.';
        setFailure({ message: error, matches: isSourceList(data?.matches) ? data.matches : [] });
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

  function cancelRequest() {
    request.current?.abort();
    request.current = null;
    stopSpeech();
    setIsLoading(false);
    setFailure(null);
  }

  function confirmClearChat() {
    cancelRequest();
    setInput('');
    setMessages([]);
    setToastMessage(null);
    clearDialog.current?.close();
  }

  function openLibrary(source?: string) {
    stopSpeech();
    setLibrary({ source });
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
          {messages.length > 0 && (
            <button onClick={() => openLibrary()} title={currentUI.browse} aria-label={currentUI.browse}
              className="flex items-center gap-2 p-2 rounded-lg bg-[#2f2f2f] text-gray-300 hover:text-white hover:bg-[#383838]">
              <BookOpen size={16} />
              <span className="hidden md:inline text-sm">{currentUI.browse}</span>
            </button>
          )}
          <button
            onClick={() => clearDialog.current?.showModal()}
            className="text-xs font-medium text-gray-400 hover:text-white bg-[#2f2f2f] hover:bg-[#383838] p-2 rounded-lg transition-colors flex items-center justify-center"
            title="Clear Chat"
          >
            <Trash2 size={16} />
          </button>
          <div className="flex bg-[#2f2f2f] rounded-lg p-1">
            <select
              value={speechRate}
              onChange={(e) => setSpeechRate(Number(e.target.value))}
              className="bg-transparent text-gray-200 outline-none border-none py-1.5 px-2 text-sm cursor-pointer hover:bg-[#383838] rounded-md"
              title="Speech Speed"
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
              aria-label="Answer language"
              onChange={(e) => { stopSpeech(); setLanguage(e.target.value as Language); }}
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
            title="Dismiss"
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
            <h2 className="text-2xl font-medium mb-8 text-center text-white">{currentUI.greeting}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
              {currentUI.examples.map((q, i) => (
                <button
                  key={i}
                  onClick={() => handleSend(q)}
                  className="text-start p-4 rounded-xl border border-white/10 text-gray-300 hover:bg-[#2f2f2f] transition-colors text-sm"
                >
                  {q}
                </button>
              ))}
            </div>
            <button onClick={() => openLibrary()} className="flex items-center gap-2 mt-5 p-2 text-sm font-medium text-amber-200 hover:text-amber-100 hover:underline underline-offset-4">
              <BookOpen size={17} /> {currentUI.browse}
            </button>
          </div>
        )}

        <div className="w-full [overflow-wrap:anywhere]" role="log" aria-label="Conversation">
          {messages.map((msg, idx) => (
            <div
              key={idx}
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
                        <div dir="auto" lang={msg.language && LANGUAGE_CODES[msg.language]}
                          className="[&>h2]:text-lg [&>h2]:font-semibold [&>h2]:text-white [&>h3]:text-base [&>h3]:font-semibold [&>ul]:list-disc [&>ol]:list-decimal [&>ul]:ps-5 [&>ol]:ps-5 [&>p]:mb-4 [&_a]:underline">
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
                            onClick={() => speak(msg.content, msg.language ?? language, speechRate)}
                            className="text-gray-400 hover:text-white transition-colors p-1"
                            title="Read aloud"
                          >
                            <Volume2 size={16} />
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
                <button onClick={() => handleSend(lastMessage.content, { retry: true })}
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

      <div className="w-full pt-3">
        <div className="max-w-3xl mx-auto px-4 pb-4 md:pb-6">
          <form
            onSubmit={e => { e.preventDefault(); handleSend(input); }}
            className="flex items-end gap-2 bg-[#2f2f2f] rounded-[24px] px-3 pb-2 pt-3 shadow-lg focus-within:ring-1 focus-within:ring-white/20 transition-all relative"
          >
            <button
              type="button"
              onClick={() => toggleListen(language, text => handleSend(text, { readAloud: true }))}
              disabled={isLoading}
              aria-pressed={isListening}
              className={`p-2 rounded-full flex-shrink-0 transition-all mb-0.5 ${isListening ? 'bg-red-500 text-white animate-pulse' : 'text-gray-400 hover:text-white'}`}
              title="Voice Input"
            >
              <Mic size={20} />
            </button>

            <textarea
              maxLength={MAX_MESSAGE_LENGTH}
              dir="auto"
              lang={LANGUAGE_CODES[language]}
              aria-label={currentUI.placeholder}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleSend(input);
                }
              }}
              placeholder={currentUI.placeholder}
              className="flex-1 min-w-0 max-h-48 bg-transparent border-none outline-none text-gray-100 placeholder:text-gray-400 resize-none py-1.5 px-1 min-h-[24px]"
              rows={1}
              disabled={isLoading}
            />

            {isLoading ? (
              <button key="stop" type="button" title={currentUI.stop} aria-label={currentUI.stop} onClick={cancelRequest}
                className="p-2 mb-1 rounded-full bg-white text-[#212121] hover:bg-gray-200">
                <Square size={15} fill="currentColor" />
              </button>
            ) : (
              <button
                key="send"
                type="submit"
                aria-label="Send message"
                disabled={!input.trim()}
                className="p-1.5 mb-1 rounded-full bg-white text-[#212121] hover:bg-gray-200 disabled:opacity-30 disabled:bg-[#424242] disabled:text-gray-500 transition-colors flex-shrink-0 mr-0.5"
              >
                <Send size={18} />
              </button>
            )}
          </form>
          <div lang={LANGUAGE_CODES[language]} dir="auto" className="text-center mt-3 text-xs text-gray-400">
            {currentUI.disclaimer}
          </div>
        </div>
      </div>

      {library && <SchemeLibrary language={language} source={library.source} onClose={() => setLibrary(null)} />}

      <dialog ref={clearDialog} aria-labelledby="clear-title"
        className="m-auto bg-[#2f2f2f] text-white rounded-2xl p-6 max-w-sm shadow-2xl border border-white/10 backdrop:bg-black/60 backdrop:backdrop-blur-sm">
        <h3 id="clear-title" className="text-xl font-semibold mb-2">Clear Conversation</h3>
        <p className="text-gray-300 mb-6 text-sm">Are you sure you want to clear the conversation and start a new chat?</p>
        <div className="flex justify-end gap-3">
          <button
            onClick={() => clearDialog.current?.close()}
            className="px-4 py-2 rounded-lg font-medium text-gray-300 hover:text-white hover:bg-[#383838] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={confirmClearChat}
            className="px-4 py-2 rounded-lg font-medium text-white bg-red-600 hover:bg-red-700 transition-colors"
          >
            Clear Chat
          </button>
        </div>
      </dialog>
    </div>
  );
}
