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
    let noiseFloor = 10;

    async function startAudio() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: false,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.1;
        source.connect(analyser);

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        setMicStatus('active');

        const detect = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(freqData);

          // Low-frequency band (~100Hz - 700Hz, bins 1..8) -> speech, thuds, claps, room rumble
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

          const threshold = Math.max(32, 130 - sensitivityRef.current * 9);
          const spike = avgHigh - prevHigh;
          const now = performance.now();

          // Genuine snap:
          // 1. Exceeds sensitivity threshold
          // 2. Clearly rises above the adaptive background noise floor
          // 3. Has a sharp transient spike
          // 4. High-frequency snap energy dominates low-frequency noise/speech/claps
          const isCrispSnap =
            avgHigh > threshold &&
            avgHigh > noiseFloor + threshold * 0.55 &&
            spike > threshold * 0.55 &&
            avgHigh > avgLow * 1.15;

          if (isCrispSnap && now - lastSnapRef.current > 850) {
            lastSnapRef.current = now;
            onSnapRef.current();
          }

          // Slowly adapt noise floor when not snapping
          if (!isCrispSnap) {
            noiseFloor = noiseFloor * 0.95 + avgHigh * 0.05;
          }
          prevHigh = avgHigh * 0.6 + prevHigh * 0.4;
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
