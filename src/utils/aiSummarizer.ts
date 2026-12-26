import type { ParsedDocument, PresentationSummary } from '../types/presentation';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
  'this', 'that', 'these', 'those', 'it', 'its', 'they', 'their', 'we', 'our',
  'you', 'your', 'can', 'may', 'might', 'must', 'into', 'about', 'over', 'more',
  'most', 'such', 'than', 'then', 'when', 'where', 'which', 'who', 'what', 'how',
]);

export function generatePresentationSummary(doc: ParsedDocument): PresentationSummary {
  const wordFreq = new Map<string, number>();
  const sentences: { text: string; page: number }[] = [];

  for (const page of doc.pages) {
    const raw = page.textContent.trim();
    if (!raw) continue;
    const pageSentences = raw
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 20);

    for (const s of pageSentences) {
      sentences.push({ text: s, page: page.index + 1 });
    }

    const words = raw.toLowerCase().match(/[a-z]{3,}/g) ?? [];
    for (const w of words) {
      if (!STOP_WORDS.has(w)) {
        wordFreq.set(w, (wordFreq.get(w) ?? 0) + 1);
      }
    }
  }

  const topKeywords = Array.from(wordFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word]) => word);

  const scoredSentences = sentences.map((s, idx) => {
    const words = s.text.toLowerCase().match(/[a-z]{3,}/g) ?? [];
    let score = 0;
    for (const w of words) {
      score += wordFreq.get(w) ?? 0;
    }
    const normalized = words.length > 0 ? score / Math.sqrt(words.length) : 0;
    const positionBoost = idx < 3 ? 1.25 : 1;
    return { ...s, score: normalized * positionBoost };
  });

  const topSentences = [...scoredSentences]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const keyTakeaways = topSentences.map((s) => s.text);

  const overview =
    topSentences.length > 0
      ? topSentences
          .slice(0, 2)
          .map((s) => s.text)
          .join(' ')
      : `Document "${doc.name}" contains ${doc.totalPages} ${doc.totalPages === 1 ? 'page' : 'pages'} ready for hands-free presentation.`;

  const slideHighlights = doc.pages.slice(0, 12).map((page) => {
    const firstSentence =
      page.textContent
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .find((s) => s.length > 12) ?? 'Visual or concise slide content.';
    return {
      page: page.index + 1,
      summary: firstSentence.length > 140 ? `${firstSentence.slice(0, 137)}...` : firstSentence,
    };
  });

  return {
    overview,
    keyTakeaways,
    topKeywords,
    slideHighlights,
  };
}

export function highlightKeywordsInHtml(html: string, keywords: string[]): string {
  if (!keywords.length) return html;
  const escaped = keywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');

  // Only replace inside text nodes, not inside HTML tags
  return html.replace(/(>[^<]+<)/g, (segment) =>
    segment.replace(
      regex,
      '<mark class="bg-amber-400/30 text-amber-200 px-1 rounded font-semibold border-b border-amber-400/60">$1</mark>'
    )
  );
}
