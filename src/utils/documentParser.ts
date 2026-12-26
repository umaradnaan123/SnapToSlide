import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import type { DocumentType, ParsedDocument, SlidePage } from '../types/presentation';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function detectFileType(fileName: string): DocumentType {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'pptx') return 'pptx';
  if (ext === 'ppt') return 'ppt';
  if (ext === 'docx') return 'docx';
  if (ext === 'doc') return 'doc';
  if (ext === 'md') return 'md';
  return 'txt';
}

export async function parseDocument(file: File): Promise<ParsedDocument> {
  const fileType = detectFileType(file.name);
  const id = `${file.name}-${file.size}-${Date.now()}`;

  if (fileType === 'pdf') {
    return parsePdf(file, id);
  }
  if (fileType === 'pptx') {
    return parsePptx(file, id);
  }
  if (fileType === 'docx') {
    return parseDocx(file, id);
  }
  if (fileType === 'ppt' || fileType === 'doc') {
    return parseLegacyBinaryDoc(file, id, fileType);
  }
  return parsePlainText(file, id, fileType);
}

async function parsePdf(file: File, id: string): Promise<ParsedDocument> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdfDoc = await loadingTask.promise;
  const pages: SlidePage[] = [];
  const textParts: string[] = [];

  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    textParts.push(pageText);
    pages.push({
      index: i - 1,
      type: 'pdf',
      pdfPageNumber: i,
      title: `Page ${i}`,
      textContent: pageText,
    });
  }

  return {
    id,
    name: file.name,
    fileType: 'pdf',
    size: file.size,
    totalPages: pdfDoc.numPages,
    pages,
    pdfDoc,
    fullText: textParts.join('\n\n'),
  };
}

async function parsePptx(file: File, id: string): Promise<ParsedDocument> {
  const arrayBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);

  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml/)?.[1] ?? '0', 10);
      const numB = parseInt(b.match(/slide(\d+)\.xml/)?.[1] ?? '0', 10);
      return numA - numB;
    });

  if (slideFiles.length === 0) {
    throw new Error('No slides found inside this PPTX archive.');
  }

  const parser = new DOMParser();
  const pages: SlidePage[] = [];
  const allText: string[] = [];

  for (let i = 0; i < slideFiles.length; i++) {
    const slidePath = slideFiles[i];
    const xmlStr = await zip.files[slidePath].async('string');
    const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');

    // Extract paragraphs (<a:p>) and text runs (<a:t>)
    const paragraphs = Array.from(xmlDoc.getElementsByTagName('a:p'));
    const lines: string[] = [];
    for (const p of paragraphs) {
      const runs = Array.from(p.getElementsByTagName('a:t'));
      const line = runs.map((r) => r.textContent ?? '').join('').trim();
      if (line) lines.push(line);
    }

    // Extract embedded images for this slide if present
    const slideNum = slidePath.match(/slide(\d+)\.xml/)?.[1] ?? String(i + 1);
    const relsPath = `ppt/slides/_rels/slide${slideNum}.xml.rels`;
    const imageUrls: string[] = [];

    if (zip.files[relsPath]) {
      const relsXml = await zip.files[relsPath].async('string');
      const relsDoc = parser.parseFromString(relsXml, 'application/xml');
      const rels = Array.from(relsDoc.getElementsByTagName('Relationship'));
      for (const rel of rels) {
        const target = rel.getAttribute('Target') ?? '';
        const type = rel.getAttribute('Type') ?? '';
        if (type.includes('/image') && target) {
          const normalizedPath = target.startsWith('../')
            ? `ppt/${target.slice(3)}`
            : `ppt/slides/${target}`;
          const imgFile = zip.files[normalizedPath];
          if (imgFile) {
            const blob = await imgFile.async('blob');
            imageUrls.push(URL.createObjectURL(blob));
          }
        }
      }
    }

    const title = lines[0] ?? `Slide ${i + 1}`;
    const bodyLines = lines.slice(1);
    const textContent = lines.join(' ');
    allText.push(textContent);

    const htmlContent = `
      <div class="pptx-slide flex flex-col justify-between h-full p-8 md:p-12 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 text-slate-100 rounded-2xl border border-white/10 shadow-2xl">
        <div>
          <div class="text-xs uppercase tracking-widest text-blue-400 font-semibold mb-3">Slide ${i + 1} of ${slideFiles.length}</div>
          <h2 class="text-2xl md:text-4xl font-bold text-white mb-6 leading-tight">${escapeHtml(title)}</h2>
          ${
            bodyLines.length > 0
              ? `<ul class="space-y-3 text-base md:text-xl text-slate-200 leading-relaxed">
                  ${bodyLines
                    .map(
                      (line) =>
                        `<li class="flex items-start gap-3"><span class="mt-2 h-2 w-2 rounded-full bg-purple-400 shrink-0"></span><span>${escapeHtml(line)}</span></li>`
                    )
                    .join('')}
                </ul>`
              : `<p class="text-slate-400 italic">Visual slide content</p>`
          }
        </div>
        ${
          imageUrls.length > 0
            ? `<div class="mt-6 grid grid-cols-${Math.min(imageUrls.length, 3)} gap-4">
                ${imageUrls
                  .map(
                    (url) =>
                      `<img src="${url}" alt="Slide visual" class="max-h-56 w-full object-contain rounded-xl bg-black/30 p-2 border border-white/10" />`
                  )
                  .join('')}
              </div>`
            : ''
        }
      </div>
    `;

    pages.push({
      index: i,
      type: 'html',
      title,
      htmlContent,
      textContent,
    });
  }

  return {
    id,
    name: file.name,
    fileType: 'pptx',
    size: file.size,
    totalPages: pages.length,
    pages,
    fullText: allText.join('\n\n'),
  };
}

async function parseDocx(file: File, id: string): Promise<ParsedDocument> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });
  const rawHtml = result.value || '<p>Empty document</p>';

  const container = document.createElement('div');
  container.innerHTML = rawHtml;
  const children = Array.from(container.children);

  const chunks: string[] = [];
  let currentChunk: string[] = [];
  let currentLength = 0;

  for (const el of children) {
    const tag = el.tagName.toLowerCase();
    const textLen = (el.textContent ?? '').length;
    const isHeadingBreak = (tag === 'h1' || tag === 'h2') && currentChunk.length > 0 && currentLength > 250;

    if (isHeadingBreak || currentLength + textLen > 1600) {
      if (currentChunk.length > 0) {
        chunks.push(currentChunk.join(''));
        currentChunk = [];
        currentLength = 0;
      }
    }
    currentChunk.push(el.outerHTML);
    currentLength += textLen;
  }
  if (currentChunk.length > 0) {
    chunks.push(currentChunk.join(''));
  }
  if (chunks.length === 0) {
    chunks.push(rawHtml);
  }

  const pages: SlidePage[] = chunks.map((chunkHtml, idx) => {
    const tmp = document.createElement('div');
    tmp.innerHTML = chunkHtml;
    const textContent = (tmp.textContent ?? '').replace(/\s+/g, ' ').trim();
    const firstHeading = tmp.querySelector('h1, h2, h3')?.textContent?.trim();

    return {
      index: idx,
      type: 'html',
      title: firstHeading || `Page ${idx + 1}`,
      textContent,
      htmlContent: `
        <div class="doc-page prose prose-invert max-w-none p-8 md:p-12 bg-slate-900/90 text-slate-100 rounded-2xl border border-white/10 shadow-xl leading-relaxed space-y-4">
          <div class="text-xs uppercase tracking-widest text-purple-400 font-semibold border-b border-white/10 pb-2 mb-4">
            ${escapeHtml(file.name)} — Page ${idx + 1} of ${chunks.length}
          </div>
          <div class="doc-body space-y-3 text-base md:text-lg">${chunkHtml}</div>
        </div>
      `,
    };
  });

  return {
    id,
    name: file.name,
    fileType: 'docx',
    size: file.size,
    totalPages: pages.length,
    pages,
    fullText: pages.map((p) => p.textContent).join('\n\n'),
  };
}

async function parseLegacyBinaryDoc(
  file: File,
  id: string,
  fileType: 'ppt' | 'doc'
): Promise<ParsedDocument> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  // Extract readable ASCII/UTF-8 runs from legacy binary .ppt / .doc
  let extracted = '';
  let current = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 32 && b <= 126) || b === 10 || b === 13) {
      current += String.fromCharCode(b);
    } else {
      if (current.trim().length >= 8) {
        extracted += current.trim() + '\n';
      }
      current = '';
    }
  }
  if (current.trim().length >= 8) {
    extracted += current.trim();
  }

  const lines = extracted
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3 && !/^[A-Za-z0-9+/=]{24,}$/.test(l));

  const pageSize = 14;
  const pages: SlidePage[] = [];
  for (let i = 0; i < Math.max(1, lines.length); i += pageSize) {
    const slice = lines.slice(i, i + pageSize);
    const pageIdx = pages.length;
    const textContent = slice.join(' ');
    pages.push({
      index: pageIdx,
      type: 'html',
      title: `${fileType.toUpperCase()} Slide ${pageIdx + 1}`,
      textContent,
      htmlContent: `
        <div class="p-8 md:p-12 bg-slate-900/90 text-slate-100 rounded-2xl border border-white/10 space-y-4">
          <div class="flex items-center justify-between text-xs uppercase tracking-widest text-amber-400">
            <span>Legacy ${fileType.toUpperCase()} Text View — Page ${pageIdx + 1}</span>
            <span>Local Extraction</span>
          </div>
          <div class="space-y-2 text-base md:text-lg text-slate-200">
            ${
              slice.length > 0
                ? slice.map((line) => `<p>${escapeHtml(line)}</p>`).join('')
                : '<p class="text-slate-400">No readable text found in legacy binary file. For full layout fidelity, convert to PDF, PPTX, or DOCX.</p>'
            }
          </div>
        </div>
      `,
    });
  }

  return {
    id,
    name: file.name,
    fileType,
    size: file.size,
    totalPages: pages.length,
    pages,
    fullText: lines.join('\n'),
  };
}

async function parsePlainText(
  file: File,
  id: string,
  fileType: 'txt' | 'md'
): Promise<ParsedDocument> {
  const text = await file.text();
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 0);
  const perPage = 6;
  const pages: SlidePage[] = [];

  for (let i = 0; i < Math.max(1, blocks.length); i += perPage) {
    const slice = blocks.slice(i, i + perPage);
    const idx = pages.length;
    pages.push({
      index: idx,
      type: 'html',
      title: `Page ${idx + 1}`,
      textContent: slice.join(' '),
      htmlContent: `
        <div class="p-8 md:p-12 bg-slate-900/90 text-slate-100 rounded-2xl border border-white/10 space-y-4">
          <div class="text-xs uppercase tracking-widest text-blue-400 font-semibold">${escapeHtml(file.name)} — Page ${idx + 1}</div>
          <div class="space-y-3 text-base md:text-lg leading-relaxed whitespace-pre-wrap">${escapeHtml(slice.join('\n\n'))}</div>
        </div>
      `,
    });
  }

  return {
    id,
    name: file.name,
    fileType,
    size: file.size,
    totalPages: pages.length,
    pages,
    fullText: text,
  };
}

export function createSamplePresentation(): ParsedDocument {
  const slides = [
    {
      title: 'AeroSlide AI: Hands-Free Presenting',
      bullets: [
        'Control slides naturally using MediaPipe hand gestures, finger snaps, pen tracking, and voice.',
        '100% private client-side processing — your documents never leave your browser.',
        'Supports PDF, PPTX, PPT, DOCX, DOC, TXT, and Markdown.',
      ],
    },
    {
      title: 'Real-Time Hand Gesture Controls',
      bullets: [
        'Swipe Right or Thumbs Up → Advance to Next Slide.',
        'Swipe Left or Thumbs Down → Return to Previous Slide.',
        'Open Palm → Pause gesture recognition; Closed Fist → Resume.',
        'Two Fingers → Toggle Laser Pointer; Index Finger → Move Pointer.',
      ],
    },
    {
      title: 'Finger Snap & Pen Object Tracking',
      bullets: [
        'Snap your fingers near the microphone to advance slides with configurable sensitivity & cooldown.',
        'Hold a pen or pencil in front of the camera and sweep right or left to navigate.',
        'Built-in motion threshold prevents accidental triggers from small jitters.',
      ],
    },
    {
      title: 'Voice Commands & Smart AI Features',
      bullets: [
        'Say "Next Slide", "Previous Slide", "Start Presentation", or "Stop Presentation".',
        'Generate instant local AI summaries and highlight key takeaways.',
        'Includes presentation timer, auto-advance, dark/light themes, and fullscreen mode.',
      ],
    },
  ];

  const pages: SlidePage[] = slides.map((s, idx) => ({
    index: idx,
    type: 'html',
    title: s.title,
    textContent: `${s.title}. ${s.bullets.join(' ')}`,
    htmlContent: `
      <div class="flex flex-col justify-between h-full p-8 md:p-14 bg-gradient-to-br from-slate-900 via-[#0d1229] to-purple-950/80 text-slate-100 rounded-2xl border border-white/10 shadow-2xl">
        <div>
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-xs font-semibold tracking-wider uppercase mb-6">
            Interactive Demo • Slide ${idx + 1} of ${slides.length}
          </div>
          <h2 class="text-3xl md:text-5xl font-bold text-white mb-8 leading-tight">${escapeHtml(s.title)}</h2>
          <ul class="space-y-4 text-lg md:text-2xl text-slate-200 leading-relaxed">
            ${s.bullets
              .map(
                (b) =>
                  `<li class="flex items-start gap-3.5"><span class="mt-2.5 h-2.5 w-2.5 rounded-full bg-gradient-to-r from-blue-400 to-purple-400 shrink-0"></span><span>${escapeHtml(b)}</span></li>`
              )
              .join('')}
          </ul>
        </div>
        <div class="pt-6 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
          <span>AeroSlide AI Presentation Engine</span>
          <span>Try a gesture, snap, or voice command</span>
        </div>
      </div>
    `,
  }));

  return {
    id: 'sample-presentation',
    name: 'AeroSlide_AI_Interactive_Demo.pptx',
    fileType: 'pptx',
    size: 24576,
    totalPages: pages.length,
    pages,
    fullText: slides.map((s) => `${s.title}. ${s.bullets.join(' ')}`).join('\n\n'),
  };
}
