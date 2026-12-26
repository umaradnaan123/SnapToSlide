import { useEffect, useRef, useState } from 'react';

interface UseSnapDetectionProps {
  enabled: boolean;
  sensitivity: number; // 1-10
  onSnap: () => void;
}

export function useSnapDetection({ enabled, sensitivity, onSnap }: UseSnapDetectionProps) {
  const [micStatus, setMicStatus] = useState<'idle' | 'active' | 'denied' | 'error'>('idle');
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const onSnapRef = useRef(onSnap);
  onSnapRef.current = onSnap;
  const sensitivityRef = useRef(sensitivity);
  sensitivityRef.current = sensitivity;
  const lastSnapRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) {
      setMicStatus('idle');
      setAudioLevel(0);
      return;
    }

    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let rafId = 0;
    let cancelled = false;
    let prevHigh = 0;

    async function startAudio() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.15;
        source.connect(analyser);

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        setMicStatus('active');

        const detect = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(freqData);

          // Low-frequency band (~100Hz - 700Hz, bins 1..8) -> speech, thuds, claps
          let lowSum = 0;
          for (let i = 1; i <= 8; i++) {
            lowSum += freqData[i];
          }
          const avgLow = lowSum / 8;

          // High-frequency band (~2kHz - 6kHz, bins 21..64) -> crisp finger snap transient
          let highSum = 0;
          for (let i = 21; i < Math.min(65, freqData.length); i++) {
            highSum += freqData[i];
          }
          const avgHigh = highSum / 44;

          setAudioLevel(Math.min(100, Math.round((avgHigh / 255) * 100)));

          const threshold = Math.max(26, 120 - sensitivityRef.current * 9);
          const spike = avgHigh - prevHigh;
          const now = performance.now();

          // Genuine snap: sharp high-freq spike that is stronger than low-freq rumble/claps
          const isCrispSnap = avgHigh > threshold && spike > threshold * 0.45 && avgHigh > avgLow * 0.85;

          if (isCrispSnap && now - lastSnapRef.current > 800) {
            lastSnapRef.current = now;
            onSnapRef.current();
          }

          prevHigh = avgHigh * 0.65 + prevHigh * 0.35;
          rafId = requestAnimationFrame(detect);
        };

        rafId = requestAnimationFrame(detect);
      } catch (err) {
        if (!cancelled) {
          const isDenied = err instanceof DOMException && err.name === 'NotAllowedError';
          setMicStatus(isDenied ? 'denied' : 'error');
        }
      }
    }

    startAudio();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };
  }, [enabled]);

  return { micStatus, audioLevel };
}
