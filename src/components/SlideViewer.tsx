import { useEffect, useRef } from 'react';
import type { ParsedDocument } from '../types/presentation';
import { highlightKeywordsInHtml } from '../utils/aiSummarizer';

interface SlideViewerProps {
  doc: ParsedDocument;
  currentPage: number;
  zoom: number;
  pointerMode: boolean;
  pointerPos: { x: number; y: number };
  highlightImportant: boolean;
  keywords: string[];
  theme: 'dark' | 'light';
}

export function SlideViewer({
  doc,
  currentPage,
  zoom,
  pointerMode,
  pointerPos,
  highlightImportant,
  keywords,
  theme,
}: SlideViewerProps) {
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const page = doc.pages[currentPage];

  useEffect(() => {
    let cancelled = false;

    async function renderPdfPage() {
      if (!doc.pdfDoc || !page || page.type !== 'pdf' || !page.pdfPageNumber) return;
      const canvas = pdfCanvasRef.current;
      if (!canvas) return;

      const pdfPage = await doc.pdfDoc.getPage(page.pdfPageNumber);
      if (cancelled) return;

      const dpr = window.devicePixelRatio || 1;
      const baseScale = 1.4 * zoom;
      const viewport = pdfPage.getViewport({ scale: baseScale * dpr });

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = `${viewport.width / dpr}px`;
      canvas.style.height = `${viewport.height / dpr}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      await pdfPage.render({
        canvasContext: ctx,
        viewport,
        canvas,
      }).promise;
    }

    renderPdfPage();
    return () => {
      cancelled = true;
    };
  }, [doc, page, currentPage, zoom]);

  if (!page) return null;

  const renderedHtml =
    page.type === 'html' && page.htmlContent
      ? highlightImportant
        ? highlightKeywordsInHtml(page.htmlContent, keywords)
        : page.htmlContent
      : '';

  return (
    <div
      className={`relative w-full h-full flex items-center justify-center overflow-auto rounded-2xl p-4 md:p-6 transition-colors duration-300 ${
        theme === 'dark' ? 'bg-slate-950/60' : 'bg-slate-100/80'
      }`}
    >
      <div
        className="relative transition-transform duration-200 ease-out max-w-5xl w-full flex justify-center"
        style={{
          transform: page.type === 'html' ? `scale(${zoom})` : undefined,
          transformOrigin: 'center center',
        }}
      >
        {page.type === 'pdf' ? (
          <div className="relative rounded-xl overflow-hidden shadow-2xl border border-white/10 bg-white">
            <canvas ref={pdfCanvasRef} className="block max-w-full h-auto" />
          </div>
        ) : (
          <div
            className="w-full min-h-[420px] md:min-h-[540px]"
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />
        )}
      </div>

      {/* On-Screen Laser Pointer */}
      {pointerMode && (
        <div
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 transition-all duration-75"
          style={{
            left: `${Math.min(96, Math.max(4, pointerPos.x * 100))}%`,
            top: `${Math.min(96, Math.max(4, pointerPos.y * 100))}%`,
          }}
        >
          <div className="relative flex items-center justify-center">
            <span className="absolute h-8 w-8 rounded-full bg-rose-500/40 animate-ping" />
            <span className="h-4 w-4 rounded-full bg-rose-500 shadow-[0_0_18px_#f43f5e] ring-2 ring-white" />
          </div>
        </div>
      )}
    </div>
  );
}
