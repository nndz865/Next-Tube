'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Sparkles } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Button, Dialog } from '@/components/common';

const SAMPLE_PHRASES = [
  'Next.js 15 Tutorial',
  'React full course',
  'TypeScript best practices',
  'CS50 Harvard AI',
  'Tailwind CSS v4',
];

type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export const VoiceSearchModal: React.FC = () => {
  const { isVoiceModalOpen, setIsVoiceModalOpen, setSearchQuery, setCurrentView, addSearchHistory } = useApp();
  const [speechSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [statusMessage, setStatusMessage] = useState(() =>
    getSpeechRecognitionCtor()
      ? 'Click the microphone to speak or pick a sample query.'
      : 'Voice recognition is not supported in this browser. Choose a quick query below.'
  );
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {}
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    const SpeechRec = getSpeechRecognitionCtor();
    if (!SpeechRec) {
      setStatusMessage('Voice recognition is not supported in this browser. Choose a quick query below.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onstart = () => {
        setIsListening(true);
        setStatusMessage('Listening... Speak now.');
      };
      rec.onresult = (event) => {
        const text = event.results?.[0]?.[0]?.transcript || '';
        if (text) setTranscript(text);
      };
      rec.onerror = () => {
        setIsListening(false);
        setStatusMessage('Microphone permission denied or unavailable. Try a sample query below.');
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      setTranscript('');
      rec.start();
    } catch {
      setIsListening(false);
      setStatusMessage('Unable to start microphone. Choose a quick query below.');
    }
  }, []);

  useEffect(() => {
    if (!isVoiceModalOpen) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      return;
    }

    const SpeechRec = getSpeechRecognitionCtor();
    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onstart = () => {
        setTranscript('');
        setIsListening(true);
        setStatusMessage('Listening... Speak now.');
      };
      rec.onresult = (event) => {
        const text = event.results?.[0]?.[0]?.transcript || '';
        if (text) setTranscript(text);
      };
      rec.onerror = () => {
        setIsListening(false);
        setStatusMessage('Microphone permission denied or unavailable. Try a sample query below.');
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
    } catch {
      // Browser may require explicit click gesture to start recognition
    }

    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, [isVoiceModalOpen]);

  const handleClose = () => {
    stopListening();
    setTranscript('');
    setIsVoiceModalOpen(false);
  };

  const handleSelectQuery = (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    stopListening();
    addSearchHistory(clean);
    setSearchQuery(clean);
    setCurrentView('home');
    setIsVoiceModalOpen(false);
  };

  return (
    <Dialog
      isOpen={isVoiceModalOpen}
      onClose={handleClose}
      title="Voice Search"
      description={statusMessage}
      maxWidthClass="max-w-md"
    >
      <div className="p-5 space-y-5">
        <div className="flex flex-col items-center justify-center py-4">
          <div className="relative flex items-center justify-center">
            {isListening && (
              <span className="absolute w-20 h-20 rounded-full bg-[#FF0033]/25 animate-ping" />
            )}
            <button
              id="voice-toggle-mic-btn"
              type="button"
              disabled={!speechSupported}
              aria-label={isListening ? 'Stop listening' : 'Start listening'}
              onClick={() => {
                if (!speechSupported) return;
                if (isListening) {
                  stopListening();
                } else {
                  startListening();
                }
              }}
              className="relative z-10 w-16 h-16 rounded-full bg-[#FF0033] hover:bg-[#D9002B] disabled:opacity-50 text-white flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
            >
              {speechSupported ? <Mic className="w-7 h-7" /> : <MicOff className="w-7 h-7" />}
            </button>
          </div>

          {transcript && (
            <div className="mt-5 p-3.5 bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-xl text-center w-full space-y-3">
              <p className="text-sm font-semibold text-[var(--text-primary)]">&ldquo;{transcript}&rdquo;</p>
              <Button id="voice-confirm-search-btn" variant="primary" size="sm" onClick={() => handleSelectQuery(transcript)}>
                Search this query
              </Button>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-[var(--border-default)]">
          <p className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#FF0033]" />
            <span>Quick Sample Queries</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                id={`voice-sample-${phrase.replace(/\s+/g, '-').toLowerCase()}`}
                onClick={() => handleSelectQuery(phrase)}
                className="text-xs px-3 py-1.5 bg-[var(--bg-chip)] hover:bg-[var(--bg-chip-hover)] rounded-full transition-colors text-[var(--text-primary)] cursor-pointer"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  );
};
