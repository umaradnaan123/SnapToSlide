import { useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { GestureEventType } from '../types/presentation';

interface UseHandGestureProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  enabled: boolean;
  cameraReady: boolean;
  paused: boolean;
  sensitivity: number; // 1-10
  onGesture: (type: GestureEventType, label: string) => void;
  onPointerMove: (x: number, y: number, active: boolean) => void;
}

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function isFingerExtended(lm: NormalizedLandmark[], tipIdx: number, pipIdx: number): boolean {
  return lm[tipIdx].y < lm[pipIdx].y - 0.02;
}

function isThumbExtended(lm: NormalizedLandmark[]): boolean {
  const distTip = Math.hypot(lm[4].x - lm[9].x, lm[4].y - lm[9].y);
  const distIp = Math.hypot(lm[3].x - lm[9].x, lm[3].y - lm[9].y);
  return distTip > distIp + 0.025;
}

export function useHandGesture({
  videoRef,
  canvasRef,
  enabled,
  cameraReady,
  paused,
  sensitivity,
  onGesture,
  onPointerMove,
}: UseHandGestureProps) {
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [detectedLabel, setDetectedLabel] = useState<string>('None');
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const lastActionRef = useRef<number>(0);
  const swipeHistoryRef = useRef<{ x: number; y: number; t: number }[]>([]);

  const onGestureRef = useRef(onGesture);
  onGestureRef.current = onGesture;
  const onPointerMoveRef = useRef(onPointerMove);
  onPointerMoveRef.current = onPointerMove;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const sensitivityRef = useRef(sensitivity);
  sensitivityRef.current = sensitivity;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    async function initModel() {
      if (landmarkerRef.current) {
        setModelStatus('ready');
        return;
      }
      try {
        setModelStatus('loading');
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
        );
        const landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
        });
        if (!cancelled) {
          landmarkerRef.current = landmarker;
          setModelStatus('ready');
        }
      } catch {
        if (!cancelled) {
          setModelStatus('error');
        }
      }
    }

    initModel();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !cameraReady || modelStatus !== 'ready') return;

    let rafId = 0;
    let lastVideoTime = -1;

    const processFrame = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const landmarker = landmarkerRef.current;

      if (!video || !canvas || !landmarker || video.readyState < 2) {
        rafId = requestAnimationFrame(processFrame);
        return;
      }

      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
      }

      const ctx = canvas.getContext('2d');
      const now = performance.now();

      if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const results = landmarker.detectForVideo(video, now);

        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }

        if (results.landmarks && results.landmarks.length > 0) {
          const lm = results.landmarks[0];

          // Draw hand skeleton
          if (ctx) {
            ctx.strokeStyle = pausedRef.current ? '#f59e0b' : '#38bdf8';
            ctx.lineWidth = 2.5;
            for (const [a, b] of HAND_CONNECTIONS) {
              ctx.beginPath();
              ctx.moveTo((1 - lm[a].x) * canvas.width, lm[a].y * canvas.height);
              ctx.lineTo((1 - lm[b].x) * canvas.width, lm[b].y * canvas.height);
              ctx.stroke();
            }
            for (let i = 0; i < lm.length; i++) {
              ctx.fillStyle = i === 8 ? '#c084fc' : '#60a5fa';
              ctx.beginPath();
              ctx.arc((1 - lm[i].x) * canvas.width, lm[i].y * canvas.height, i === 8 ? 6 : 3.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          const thumb = isThumbExtended(lm);
          const index = isFingerExtended(lm, 8, 6);
          const middle = isFingerExtended(lm, 12, 10);
          const ring = isFingerExtended(lm, 16, 14);
          const pinky = isFingerExtended(lm, 20, 18);

          const cooldown = Math.max(450, 1300 - sensitivityRef.current * 80);
          const canTrigger = now - lastActionRef.current > cooldown;

          // 1. Open Palm (all 5 extended) -> Pause
          if (thumb && index && middle && ring && pinky) {
            setDetectedLabel('Open Palm (Pause)');
            onPointerMoveRef.current(0.5, 0.5, false);
            if (!pausedRef.current && canTrigger) {
              lastActionRef.current = now;
              onGestureRef.current('open_palm', 'Open Palm — Paused');
            }
          }
          // 2. Closed Fist (none extended) -> Resume
          else if (!thumb && !index && !middle && !ring && !pinky) {
            setDetectedLabel('Closed Fist (Resume)');
            onPointerMoveRef.current(0.5, 0.5, false);
            if (pausedRef.current && canTrigger) {
              lastActionRef.current = now;
              onGestureRef.current('closed_fist', 'Closed Fist — Resumed');
            }
          }
          // Skip other gestures if paused
          else if (!pausedRef.current) {
            // 3. Index Finger only -> Pointer control
            if (index && !middle && !ring && !pinky) {
              setDetectedLabel('Index Finger (Pointer)');
              onPointerMoveRef.current(1 - lm[8].x, lm[8].y, true);
            }
            // 4. Two Fingers (Peace sign) -> Toggle Pointer Mode
            else if (index && middle && !ring && !pinky) {
              setDetectedLabel('Two Fingers (Pointer Mode)');
              if (canTrigger) {
                lastActionRef.current = now;
                onGestureRef.current('two_fingers', 'Two Fingers — Pointer Mode');
              }
            }
            // 5. Thumbs Up / Down (only thumb extended, others curled)
            else if (thumb && !index && !middle && !ring && !pinky) {
              const thumbUp = lm[4].y < lm[3].y - 0.03 && lm[4].y < lm[5].y;
              const thumbDown = lm[4].y > lm[3].y + 0.03 && lm[4].y > lm[5].y;
              if (thumbUp) {
                setDetectedLabel('Thumbs Up (Next)');
                if (canTrigger) {
                  lastActionRef.current = now;
                  onGestureRef.current('thumbs_up', 'Thumbs Up — Next Slide');
                }
              } else if (thumbDown) {
                setDetectedLabel('Thumbs Down (Prev)');
                if (canTrigger) {
                  lastActionRef.current = now;
                  onGestureRef.current('thumbs_down', 'Thumbs Down — Previous Slide');
                }
              }
            } else {
              onPointerMoveRef.current(0.5, 0.5, false);
            }

            // 6. Directional Swipe Left / Right using 350ms sliding window of palm center
            const palmX = 1 - (lm[0].x + lm[9].x) / 2; // mirrored: moving right in real life = +dx
            const palmY = (lm[0].y + lm[9].y) / 2;
            swipeHistoryRef.current.push({ x: palmX, y: palmY, t: now });
            swipeHistoryRef.current = swipeHistoryRef.current.filter((p) => now - p.t <= 350);

            if (swipeHistoryRef.current.length >= 4 && canTrigger) {
              const oldest = swipeHistoryRef.current[0];
              const totalDx = palmX - oldest.x;
              const totalDy = Math.abs(palmY - oldest.y);
              const swipeDistance = Math.max(0.12, 0.36 - sensitivityRef.current * 0.022);

              // Require clear horizontal dominance over vertical movement
              if (Math.abs(totalDx) > swipeDistance && Math.abs(totalDx) > totalDy * 1.4) {
                lastActionRef.current = now;
                swipeHistoryRef.current = [];
                if (totalDx > 0) {
                  setDetectedLabel('RIGHT SWIPE (Next)');
                  onGestureRef.current('swipe_right', 'RIGHT SWIPE — Next Slide');
                } else {
                  setDetectedLabel('LEFT SWIPE (Prev)');
                  onGestureRef.current('swipe_left', 'LEFT SWIPE — Previous Slide');
                }
              }
            }
          }
        } else {
          setDetectedLabel('No Hand Detected');
          swipeHistoryRef.current = [];
          onPointerMoveRef.current(0.5, 0.5, false);
        }
      }

      rafId = requestAnimationFrame(processFrame);
    };

    rafId = requestAnimationFrame(processFrame);
    return () => cancelAnimationFrame(rafId);
  }, [enabled, cameraReady, modelStatus, videoRef, canvasRef]);

  return { modelStatus, detectedLabel };
}
