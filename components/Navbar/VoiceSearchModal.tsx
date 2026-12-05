'use client';

import React, { useState, useEffect, useRef } from 'react';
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

export const VoiceSearchModal: React.FC = () => {
  const { isVoiceModalOpen, setIsVoiceModalOpen, setSearchQuery, setCurrentView, addSearchHistory } = useApp();
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [speechSupported, setSpeechSupported] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Click the microphone to speak or pick a sample query.');
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    if (!isVoiceModalOpen) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    setTranscript('');
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
      setStatusMessage('Voice recognition is not supported in this browser. Choose a quick query below.');
      return;
    }

    setSpeechSupported(true);
    try {
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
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
      setIsListening(true);
      setStatusMessage('Listening... Speak now.');
    } catch {
      setIsListening(false);
      setStatusMessage('Unable to start microphone. Choose a quick query below.');
    }

    return () => {
      recognitionRef.current?.stop();
    };
  }, [isVoiceModalOpen]);

  const handleSelectQuery = (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    addSearchHistory(clean);
    setSearchQuery(clean);
    setCurrentView('home');
    setIsVoiceModalOpen(false);
  };

  return (
    <Dialog
      isOpen={isVoiceModalOpen}
      onClose={() => setIsVoiceModalOpen(false)}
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
                  recognitionRef.current?.stop();
                  setIsListening(false);
                } else {
                  try {
                    (recognitionRef.current as unknown as { start: () => void })?.start();
                    setIsListening(true);
                    setStatusMessage('Listening... Speak now.');
                  } catch {}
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
