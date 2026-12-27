import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Highlighter,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Moon,
  Pause,
  Play,
  Sparkles,
  Sun,
  Timer,
  Upload,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import type { ParsedDocument } from './types/presentation';
import { createSamplePresentation, parseDocument } from './utils/documentParser';
import { generatePresentationSummary } from './utils/aiSummarizer';
import { useSnapDetection } from './hooks/useSnapDetection';
import { useVoiceCommands, type VoiceCommandType } from './hooks/useVoiceCommands';
import { SlideViewer } from './components/SlideViewer';

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function App() {
  const [doc, setDoc] = useState<ParsedDocument>(() => createSamplePresentation());
  const [currentPage, setCurrentPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [snapEnabled, setSnapEnabled] = useState(false);
  const [snapSensitivity, setSnapSensitivity] = useState(6);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [highlightImportant, setHighlightImportant] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const [notification, setNotification] = useState<string | null>(null);
  const [logs, setLogs] = useState<{ id: string; label: string }[]>([]);

  const viewerContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const summary = useMemo(() => generatePresentationSummary(doc), [doc]);

  const showToast = useCallback((msg: string) => {
    setNotification(msg);
    setLogs((prev) => [{ id: `${Date.now()}-${Math.random()}`, label: msg }, ...prev.slice(0, 5)]);
    setTimeout(() => {
      setNotification((curr) => (curr === msg ? null : curr));
    }, 1200);
  }, []);

  const goNext = useCallback(() => {
    setCurrentPage((p) => Math.min(doc.totalPages - 1, p + 1));
  }, [doc.totalPages]);

  const goPrev = useCallback(() => {
    setCurrentPage((p) => Math.max(0, p - 1));
  }, []);

  const handleFile = useCallback(async (file: File) => {
    setIsLoadingFile(true);
    setUploadError(null);
    try {
      const parsed = await parseDocument(file);
      setDoc(parsed);
      setCurrentPage(0);
      setZoom(1);
      setElapsedSeconds(0);
      setTimerRunning(true);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse document.');
    } finally {
      setIsLoadingFile(false);
    }
  }, []);

  // 1. Finger Snap Detection -> Next Slide
  const handleSnap = useCallback(() => {
    showToast('SNAP DETECTED – NEXT SLIDE');
    goNext();
  }, [showToast, goNext]);

  const { micStatus, audioLevel } = useSnapDetection({
    enabled: snapEnabled,
    sensitivity: snapSensitivity,
    onSnap: handleSnap,
  });

  // 2. Voice Commands -> Strictly "Next" or "Previous"
  const handleVoiceCommand = useCallback(
    (cmd: VoiceCommandType) => {
      if (cmd === 'next') {
        showToast('VOICE: "NEXT" – NEXT SLIDE');
        goNext();
      } else if (cmd === 'prev') {
        showToast('VOICE: "PREVIOUS" – PREVIOUS SLIDE');
        goPrev();
      }
    },
    [showToast, goNext, goPrev]
  );

  const { voiceStatus, voiceError, lastTranscript } = useVoiceCommands({
    enabled: voiceEnabled,
    onCommand: handleVoiceCommand,
  });

  const toggleFullscreen = useCallback(async () => {
    if (!document.fullscreenElement && viewerContainerRef.current) {
      await viewerContainerRef.current.requestFullscreen();
      setIsFullscreen(true);
    } else if (document.fullscreenElement) {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, toggleFullscreen]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const isDark = theme === 'dark';
  const panelClass = isDark ? 'glass-panel text-slate-100' : 'glass-panel-light text-slate-900';

  return (
    <div
      className={`min-h-screen transition-colors duration-300 ${
        isDark
          ? 'bg-[#07080f] text-slate-100 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/40 via-[#07080f] to-[#07080f]'
          : 'bg-slate-100 text-slate-900'
      }`}
    >
      {/* Top Navbar */}
      <header className={`sticky top-0 z-40 border-b ${isDark ? 'border-white/10 bg-[#07080f]/80' : 'border-slate-200 bg-white/80'} backdrop-blur-xl`}>
        <div className="max-w-[1600px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-lg neon-glow-purple">
              <Mic className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-none">AeroSlide AI</h1>
              <p className="text-xs text-slate-400">Snap &amp; Voice-Controlled Presentation</p>
            </div>
          </div>

          <div className="flex items-center gap-2 md:gap-3">
            <button
              onClick={() => setTimerRunning((r) => !r)}
              className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono border transition cursor-pointer ${
                timerRunning
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                  : isDark
                  ? 'bg-white/5 border-white/10 text-slate-300'
                  : 'bg-slate-200/70 border-slate-300 text-slate-700'
              }`}
              title="Toggle presentation timer"
            >
              <Timer className="w-3.5 h-3.5" />
              <span>{formatTime(elapsedSeconds)}</span>
              {timerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            </button>

            <button
              onClick={() => setShowSummary((s) => !s)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/30 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden md:inline">AI Summary</span>
            </button>

            <button
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className={`p-2 rounded-xl border transition cursor-pointer ${
                isDark ? 'bg-white/5 hover:bg-white/10 border-white/10' : 'bg-slate-200 hover:bg-slate-300 border-slate-300'
              }`}
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <main className="max-w-[1600px] mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Upload + Presentation Viewer */}
        <section className="lg:col-span-8 xl:col-span-9 flex flex-col gap-4">
          {/* Interactive Upload Bar */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
            className={`${panelClass} rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 transition ${
              isDragging ? 'ring-2 ring-blue-500 bg-blue-500/10' : ''
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-blue-500/15 text-blue-400 shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate">{doc.name}</div>
                <div className="text-xs text-slate-400">
                  {doc.fileType.toUpperCase()} • {doc.totalPages} {doc.totalPages === 1 ? 'page' : 'pages'} • Processed locally
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.pptx,.ppt,.docx,.doc,.txt,.md"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoadingFile}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white text-xs font-semibold shadow-lg transition cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                <span>{isLoadingFile ? 'Processing...' : 'Upload Document'}</span>
              </button>
            </div>
          </div>

          {uploadError && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 px-4 py-2.5 text-sm">
              {uploadError}
            </div>
          )}

          {/* Presentation Viewer */}
          <div
            ref={viewerContainerRef}
            className={`${panelClass} relative rounded-3xl p-3 md:p-4 flex flex-col gap-3 min-h-[540px] lg:min-h-[640px]`}
          >
            {notification && (
              <div className="pointer-events-none absolute top-6 left-1/2 -translate-x-1/2 z-40 px-5 py-2 rounded-full bg-gradient-to-r from-blue-600/95 to-purple-600/95 text-white text-sm font-bold tracking-wider shadow-2xl border border-white/20 backdrop-blur-md">
                {notification}
              </div>
            )}

            <div className="flex-1 min-h-0">
              <SlideViewer
                doc={doc}
                currentPage={currentPage}
                zoom={zoom}
                pointerMode={false}
                pointerPos={{ x: 0.5, y: 0.5 }}
                highlightImportant={highlightImportant}
                keywords={summary.topKeywords}
                theme={theme}
              />
            </div>

            {/* Viewer Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
              <div className="flex items-center gap-2">
                <button
                  onClick={goPrev}
                  disabled={currentPage === 0}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 disabled:opacity-35 text-xs font-medium transition cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Prev</span>
                </button>
                <span className="text-xs font-mono px-2">
                  {currentPage + 1} / {doc.totalPages}
                </span>
                <button
                  onClick={goNext}
                  disabled={currentPage >= doc.totalPages - 1}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 disabled:opacity-35 text-xs font-medium transition cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/15 transition cursor-pointer"
                  title="Zoom out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono w-12 text-center">{Math.round(zoom * 100)}%</span>
                <button
                  onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/15 transition cursor-pointer"
                  title="Zoom in"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setZoom(1)}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/15 transition cursor-pointer"
                  title="Reset zoom"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <div className="w-px h-5 bg-white/10 mx-1" />

                <button
                  onClick={() => setHighlightImportant((h) => !h)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                    highlightImportant
                      ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                      : 'bg-white/5 hover:bg-white/15'
                  }`}
                  title="Highlight Important Content"
                >
                  <Highlighter className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Highlight</span>
                </button>

                <button
                  onClick={toggleFullscreen}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/15 transition cursor-pointer"
                  title="Fullscreen (F)"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* AI Summary Drawer */}
          {showSummary && (
            <div className={`${panelClass} rounded-2xl p-5 border border-purple-500/30 space-y-4`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-purple-400 font-semibold">
                  <Sparkles className="w-4 h-4" />
                  <span>AI Presentation Summary</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {summary.topKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-2 py-0.5 rounded-full text-[11px] bg-blue-500/15 text-blue-300 border border-blue-500/30"
                    >
                      #{kw}
                    </span>
                  ))}
                </div>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">{summary.overview}</p>
              {summary.keyTakeaways.length > 0 && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Key Takeaways
                  </div>
                  <ul className="space-y-1.5 text-sm text-slate-300 list-disc list-inside">
                    {summary.keyTakeaways.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right Column: Snap & Voice Controls Only */}
        <aside className="lg:col-span-4 xl:col-span-3 flex flex-col gap-4">
          {/* Finger Snap Detection */}
          <div className={`${panelClass} rounded-3xl p-4 space-y-3`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {snapEnabled ? (
                  <Mic className="w-4 h-4 text-purple-400" />
                ) : (
                  <MicOff className="w-4 h-4 text-slate-400" />
                )}
                <span>Finger Snap Detection</span>
              </div>
              <button
                onClick={() => setSnapEnabled((v) => !v)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer transition ${
                  snapEnabled ? 'bg-purple-600 text-white' : 'bg-white/10 text-slate-300'
                }`}
              >
                {snapEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            {snapEnabled && (
              <div className="space-y-2">
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-75"
                    style={{ width: `${audioLevel}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-400 flex justify-between">
                  <span>Mic: {micStatus}</span>
                  <span>Snap once → Next slide</span>
                </div>
              </div>
            )}

            <label className="block space-y-1 pt-1">
              <div className="flex justify-between text-xs text-slate-400">
                <span>Snap Sensitivity</span>
                <span className="font-mono">{snapSensitivity}/10</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={snapSensitivity}
                onChange={(e) => setSnapSensitivity(Number(e.target.value))}
                className="w-full accent-purple-500"
              />
            </label>
          </div>

          {/* Strict Voice Commands */}
          <div className={`${panelClass} rounded-3xl p-4 space-y-3`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {voiceEnabled ? (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
                <span>Voice Commands</span>
              </div>
              <button
                onClick={() => setVoiceEnabled((v) => !v)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer transition ${
                  voiceEnabled ? 'bg-emerald-600 text-white' : 'bg-white/10 text-slate-300'
                }`}
              >
                {voiceEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className={`text-xs space-y-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              <p>Listens strictly for exact commands:</p>
              <div className="flex gap-2 pt-1">
                <span
                  className={`px-2 py-0.5 rounded-lg border font-mono ${
                    isDark
                      ? 'bg-white/5 border-white/10 text-slate-200'
                      : 'bg-slate-200/80 border-slate-300 text-slate-800'
                  }`}
                >
                  &quot;Next&quot;
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg border font-mono ${
                    isDark
                      ? 'bg-white/5 border-white/10 text-slate-200'
                      : 'bg-slate-200/80 border-slate-300 text-slate-800'
                  }`}
                >
                  &quot;Previous&quot;
                </span>
              </div>
            </div>

            {voiceEnabled && (
              <div
                className={`text-[11px] rounded-xl px-3 py-2 border ${
                  isDark
                    ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20'
                    : 'text-emerald-800 bg-emerald-100 border-emerald-300'
                }`}
              >
                {voiceStatus === 'unsupported'
                  ? 'Web Speech API not supported in this browser.'
                  : voiceStatus === 'error'
                  ? `Voice error: ${voiceError || 'Microphone permission denied.'}`
                  : lastTranscript
                  ? `Last heard: "${lastTranscript}"`
                  : 'Listening for "Next" or "Previous"...'}
              </div>
            )}
          </div>

          {/* Recent Triggers */}
          <div className={`${panelClass} rounded-3xl p-4 space-y-2`}>
            <div className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Recent Triggers
            </div>
            {logs.length === 0 ? (
              <p className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>No snaps or voice commands yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {logs.map((log) => (
                  <li
                    key={log.id}
                    className={`text-xs px-2.5 py-1.5 rounded-xl border truncate ${
                      isDark
                        ? 'bg-white/5 border-white/5 text-slate-200'
                        : 'bg-slate-200/70 border-slate-300 text-slate-800'
                    }`}
                  >
                    {log.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </main>

      {/* SEO Guides, Internal Links & FAQ Footer */}
      <footer className={`max-w-[1600px] mx-auto px-4 md:px-6 pb-10 pt-4 border-t ${isDark ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-600'}`}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          <div className="space-y-2">
            <h2 className={`text-sm font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
              SnapToSlide – Hands-Free Presentation Controller
            </h2>
            <p className="leading-relaxed">
              Free online presentation controller &amp; hands-free presentation software. Control PowerPoint (PPTX), PDF, DOCX, and Markdown slides without a remote using local finger snap detection and strict &quot;Next&quot; / &quot;Previous&quot; voice commands.
            </p>
          </div>
          <div className="space-y-2">
            <h2 className={`text-sm font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
              Guides &amp; Resources
            </h2>
            <ul className="space-y-1">
              <li><a className="hover:underline" href="/SnapToSlide/gesture-controlled-presentation/">Hands-Free Presentation Controller</a></li>
              <li><a className="hover:underline" href="/SnapToSlide/voice-controlled-slides/">Voice-Controlled Slides (Next &amp; Previous)</a></li>
              <li><a className="hover:underline" href="/SnapToSlide/how-to-control-powerpoint-with-gestures/">How to Control PowerPoint &amp; PDFs</a></li>
              <li><a className="hover:underline" href="/SnapToSlide/presentation-without-remote/">Present Without a Remote Clicker</a></li>
              <li><a className="hover:underline" href="/SnapToSlide/how-it-works/">How SnapToSlide Works</a></li>
              <li><a className="hover:underline" href="/SnapToSlide/faq/">Frequently Asked Questions</a></li>
            </ul>
          </div>
          <div className="space-y-2">
            <h2 className={`text-sm font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
              Quick FAQ
            </h2>
            <p><strong>Is SnapToSlide free?</strong> Yes, 100% free with local browser processing.</p>
            <p><strong>Which browsers work?</strong> Chrome, Edge, and Safari.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
