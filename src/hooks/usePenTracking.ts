import { useEffect, useRef, useState } from 'react';

interface UsePenTrackingProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  enabled: boolean;
  cameraReady: boolean;
  sensitivity: number; // 1-10
  onPenSwipe: (direction: 'right' | 'left') => void;
}

export function usePenTracking({
  videoRef,
  enabled,
  cameraReady,
  sensitivity,
  onPenSwipe,
}: UsePenTrackingProps) {
  const [penStatus, setPenStatus] = useState<'idle' | 'tracking'>('idle');
  const [motionX, setMotionX] = useState<number>(0);
  const [penPos, setPenPos] = useState<{ x: number; y: number } | null>(null);

  const onPenSwipeRef = useRef(onPenSwipe);
  onPenSwipeRef.current = onPenSwipe;
  const sensitivityRef = useRef(sensitivity);
  sensitivityRef.current = sensitivity;

  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const historyRef = useRef<{ x: number; t: number }[]>([]);
  const lastTriggerRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled || !cameraReady) {
      setPenStatus('idle');
      setMotionX(0);
      setPenPos(null);
      prevFrameRef.current = null;
      historyRef.current = [];
      return;
    }

    setPenStatus('tracking');
    if (!offscreenRef.current) {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 120;
      offscreenRef.current = c;
    }

    const canvas = offscreenRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let rafId = 0;

    const track = () => {
      const video = videoRef.current;
      if (!video || !ctx || video.readyState < 2) {
        rafId = requestAnimationFrame(track);
        return;
      }

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const now = performance.now();

      if (prevFrameRef.current) {
        const prev = prevFrameRef.current;
        let sumX = 0;
        let sumY = 0;
        let count = 0;
        const diffSumThreshold = 55;

        for (let y = 0; y < canvas.height; y += 2) {
          for (let x = 0; x < canvas.width; x += 2) {
            const idx = (y * canvas.width + x) * 4;
            const dr = Math.abs(frame[idx] - prev[idx]);
            const dg = Math.abs(frame[idx + 1] - prev[idx + 1]);
            const db = Math.abs(frame[idx + 2] - prev[idx + 2]);
            if (dr + dg + db > diffSumThreshold) {
              // Mirrored X so moving pen right in real life = positive dx
              sumX += canvas.width - x;
              sumY += y;
              count++;
            }
          }
        }

        if (count > 8 && count < 4500) {
          const centroidX = sumX / count / canvas.width; // 0..1
          const centroidY = sumY / count / canvas.height; // 0..1
          setPenPos({ x: centroidX, y: centroidY });

          historyRef.current.push({ x: centroidX, t: now });
          // Keep last 350ms of motion history
          historyRef.current = historyRef.current.filter((p) => now - p.t <= 350);

          if (historyRef.current.length >= 3) {
            const oldest = historyRef.current[0];
            const totalDx = centroidX - oldest.x;
            setMotionX(Math.round(totalDx * 100));

            const minSwipeDistance = Math.max(0.12, 0.36 - sensitivityRef.current * 0.022);
            if (now - lastTriggerRef.current > 800) {
              if (totalDx > minSwipeDistance) {
                lastTriggerRef.current = now;
                historyRef.current = [];
                onPenSwipeRef.current('right');
              } else if (totalDx < -minSwipeDistance) {
                lastTriggerRef.current = now;
                historyRef.current = [];
                onPenSwipeRef.current('left');
              }
            }
          }
        } else {
          setPenPos(null);
          setMotionX(0);
          historyRef.current = historyRef.current.filter((p) => now - p.t <= 200);
        }
      }

      prevFrameRef.current = new Uint8ClampedArray(frame);
      rafId = requestAnimationFrame(track);
    };

    rafId = requestAnimationFrame(track);
    return () => cancelAnimationFrame(rafId);
  }, [enabled, cameraReady, videoRef]);

  return { penStatus, motionX, penPos };
}
