import { X, Hand, Mic, PenTool, Volume2, Keyboard } from 'lucide-react';

interface GestureTutorialModalProps {
  open: boolean;
  onClose: () => void;
}

export function GestureTutorialModal({ open, onClose }: GestureTutorialModalProps) {
  if (!open) return null;

  const handGestures = [
    { gesture: 'Swipe Right', action: 'Next slide / page' },
    { gesture: 'Swipe Left', action: 'Previous slide / page' },
    { gesture: 'Thumbs Up', action: 'Next slide / page' },
    { gesture: 'Thumbs Down', action: 'Previous slide / page' },
    { gesture: 'Open Palm', action: 'Pause gesture controls' },
    { gesture: 'Closed Fist', action: 'Resume gesture controls' },
    { gesture: 'Two Fingers (Peace)', action: 'Toggle Laser Pointer mode' },
    { gesture: 'Index Finger', action: 'Move on-screen laser pointer' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="glass-panel max-w-3xl w-full rounded-3xl p-6 md:p-8 text-slate-100 max-h-[90vh] overflow-y-auto border border-purple-500/30">
        <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
              Hands-Free Presentation Guide
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Control your slides with hand gestures, finger snaps, pen movements, and voice.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/15 transition"
            aria-label="Close tutorial"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
            <div className="flex items-center gap-2 text-blue-400 font-semibold mb-3">
              <Hand className="w-5 h-5" />
              <span>MediaPipe Hand Gestures</span>
            </div>
            <ul className="space-y-2 text-sm">
              {handGestures.map((item) => (
                <li key={item.gesture} className="flex justify-between gap-2 border-b border-white/5 pb-1.5">
                  <span className="font-medium text-slate-200">{item.gesture}</span>
                  <span className="text-slate-400 text-right">{item.action}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <div className="flex items-center gap-2 text-purple-400 font-semibold mb-2">
                <Mic className="w-5 h-5" />
                <span>Finger Snap Detection</span>
              </div>
              <p className="text-sm text-slate-300">
                Enable <strong>Snap Detection</strong> to advance slides with a crisp finger snap. A 750ms cooldown prevents accidental double-skips.
              </p>
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <div className="flex items-center gap-2 text-cyan-400 font-semibold mb-2">
                <PenTool className="w-5 h-5" />
                <span>Pen / Object Tracking</span>
              </div>
              <p className="text-sm text-slate-300">
                Hold a pen or pencil in front of your camera and sweep it <strong>Right</strong> (Next) or <strong>Left</strong> (Previous).
              </p>
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold mb-2">
                <Volume2 className="w-5 h-5" />
                <span>Voice Commands</span>
              </div>
              <p className="text-sm text-slate-300">
                Say <em>&quot;Next&quot;</em>, <em>&quot;Previous&quot;</em>, <em>&quot;Start Presentation&quot;</em>, or <em>&quot;Stop Presentation&quot;</em>.
              </p>
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <div className="flex items-center gap-2 text-amber-400 font-semibold mb-2">
                <Keyboard className="w-5 h-5" />
                <span>Keyboard Shortcuts</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                <kbd className="px-1.5 py-0.5 rounded bg-white/10">→</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white/10">Space</kbd> Next •{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-white/10">←</kbd> Prev •{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-white/10">F</kbd> Fullscreen •{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-white/10">P</kbd> Pointer
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 font-semibold text-white shadow-lg transition cursor-pointer"
          >
            Got It, Let&apos;s Present
          </button>
        </div>
      </div>
    </div>
  );
}
