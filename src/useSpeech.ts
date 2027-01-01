import { useCallback, useEffect, useRef, useState } from 'react';
import { LANGUAGE_CODES, type Language } from './shared';
import type { Message } from './history';

// SpeechRecognition is still vendor-prefixed in some browsers.
interface Recognition {
  lang: string;
  start(): void;
  abort(): void;
  onresult(event: { results: { transcript: string }[][] }): void;
  onerror(event: { error: string }): void;
  onend(): void;
}

type VoiceWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

const errors: Record<string, string> = {
  'not-allowed': 'Allow microphone access in your browser settings to use voice input.',
  'audio-capture': 'Check that your microphone is connected and available.',
  network: 'Speech recognition is unavailable. Check your connection or type your question.',
  'no-speech': 'No speech detected. Please try again.',
};

export function useSpeech(notify: (message: string | null) => void) {
  const [isListening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState<Message | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const playback = useRef<SpeechSynthesisUtterance | null>(null);

  const stopSpeech = useCallback(() => {
    const active = recognition.current;
    recognition.current = null;
    playback.current = null;
    active?.abort();
    window.speechSynthesis?.cancel();
    setListening(false);
    setSpeaking(null);
  }, []);

  useEffect(() => stopSpeech, [stopSpeech]);

  function speak(message: Message, defaultLanguage: Language, rate: number) {
    stopSpeech();
    const synthesis = window.speechSynthesis;
    if (!synthesis || !window.SpeechSynthesisUtterance) {
      notify('Read aloud is unavailable in this browser.');
      return;
    }

    const language = message.language ?? defaultLanguage;
    const text = message.content.replace(/^(?:#{1,6}|[-*+])[ \t]+/gm, '')
      .replace(/\*\*|__/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = LANGUAGE_CODES[language];
    utterance.rate = rate;
    const base = utterance.lang.split('-')[0];
    const voices = synthesis.getVoices().filter(v => v.lang.split(/[-_]/)[0] === base);
    const exact = voices.filter(v => v.lang.replace('_', '-') === utterance.lang);
    utterance.voice = exact.find(v => v.localService) ?? voices.find(v => v.localService)
      ?? exact[0] ?? voices[0] ?? null;
    const finish = () => {
      if (playback.current !== utterance) return;
      playback.current = null;
      setSpeaking(null);
    };
    utterance.onend = finish;
    utterance.onerror = event => {
      if (playback.current !== utterance) return;
      finish();
      if (!['canceled', 'interrupted'].includes(event.error)) {
        notify(`Could not read aloud. Check that a voice for ${language} is installed.`);
      }
    };
    playback.current = utterance;
    setSpeaking(message);
    try {
      synthesis.speak(utterance);
    } catch {
      finish();
      notify('Could not start playback. Check the speech settings in your browser.');
    }
  }

  function toggleListen(language: Language, onResult: (text: string) => void) {
    if (recognition.current) {
      stopSpeech();
      return;
    }
    const browser = window as VoiceWindow;
    const Recognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Recognition) {
      notify('Voice input is unavailable in this browser. Please type your question.');
      return;
    }

    try {
      stopSpeech();
      notify(null);
      const active = new Recognition();
      recognition.current = active;
      active.lang = LANGUAGE_CODES[language];
      active.onresult = event => {
        if (recognition.current !== active) return;
        const text = event.results[0]?.[0]?.transcript;
        stopSpeech();
        if (text) onResult(text);
      };
      const finish = () => {
        if (recognition.current !== active) return;
        recognition.current = null;
        setListening(false);
      };
      active.onend = finish;
      active.onerror = event => {
        if (recognition.current !== active) return;
        if (event.error !== 'aborted') notify(errors[event.error] ?? 'Could not recognize speech. Try again.');
        finish();
      };
      active.start();
      setListening(true);
    } catch {
      recognition.current = null;
      setListening(false);
      notify('Could not start voice input. Check your microphone settings.');
    }
  }

  return { isListening, speaking, toggleListen, speak, stopSpeech };
}
