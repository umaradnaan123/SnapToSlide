import { useEffect, useRef, useState } from 'react';

export type VoiceCommandType = 'next' | 'prev';

interface UseVoiceCommandsProps {
  enabled: boolean;
  onCommand: (cmd: VoiceCommandType, transcript: string) => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string; confidence?: number };
    };
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function useVoiceCommands({ enabled, onCommand }: UseVoiceCommandsProps) {
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'listening' | 'unsupported' | 'error'>('idle');
  const [voiceError, setVoiceError] = useState<string>('');
  const [lastTranscript, setLastTranscript] = useState<string>('');
  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;
  const lastTriggerRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) {
      setVoiceStatus('idle');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceStatus('unsupported');
      return;
    }

    let stopped = false;
    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      const startIdx = event.resultIndex ?? event.results.length - 1;
      for (let i = startIdx; i < event.results.length; i++) {
        const result = event.results[i];
        const alt = result[0];
        const confidence = alt.confidence ?? 1;

        // Ignore low-confidence noise/disturbances
        if (!result.isFinal && confidence < 0.65) continue;

        const cleaned = alt.transcript
          .replace(/[.,!?;:'"]/g, '')
          .trim()
          .toLowerCase();

        // Strictly accept ONLY exact "next" or "previous"
        if (cleaned !== 'next' && cleaned !== 'previous') continue;

        const now = performance.now();
        if (now - lastTriggerRef.current < 900) continue;

        lastTriggerRef.current = now;
        setLastTranscript(cleaned);
        onCommandRef.current(cleaned === 'next' ? 'next' : 'prev', cleaned);
      }
    };

    recognition.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') {
        setVoiceError(e.error);
      }
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'network') {
        setVoiceStatus('error');
        stopped = true;
      }
    };

    recognition.onend = () => {
      if (!stopped) {
        setTimeout(() => {
          if (!stopped) {
            try {
              recognition.start();
            } catch {
              // ignore restart race
            }
          }
        }, 250);
      }
    };

    try {
      recognition.start();
      setVoiceStatus('listening');
    } catch {
      setVoiceStatus('error');
    }

    return () => {
      stopped = true;
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    };
  }, [enabled]);

  return { voiceStatus, voiceError, lastTranscript };
}
