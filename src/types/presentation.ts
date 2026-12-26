import type { PDFDocumentProxy } from 'pdfjs-dist';

export type DocumentType = 'pdf' | 'pptx' | 'ppt' | 'docx' | 'doc' | 'txt' | 'md';

export interface SlidePage {
  index: number;
  type: 'pdf' | 'html';
  htmlContent?: string;
  title?: string;
  textContent: string;
  pdfPageNumber?: number;
}

export interface ParsedDocument {
  id: string;
  name: string;
  fileType: DocumentType;
  size: number;
  totalPages: number;
  pages: SlidePage[];
  pdfDoc?: PDFDocumentProxy;
  fullText: string;
}

export type GestureEventType =
  | 'swipe_right'
  | 'swipe_left'
  | 'thumbs_up'
  | 'thumbs_down'
  | 'open_palm'
  | 'closed_fist'
  | 'two_fingers'
  | 'index_pointer'
  | 'snap_next'
  | 'pen_right'
  | 'pen_left'
  | 'voice_next'
  | 'voice_prev'
  | 'voice_start'
  | 'voice_stop';

export interface GestureLogItem {
  id: string;
  type: GestureEventType;
  label: string;
  timestamp: number;
}

export interface ControlSettings {
  cameraEnabled: boolean;
  handGesturesEnabled: boolean;
  penTrackingEnabled: boolean;
  snapDetectionEnabled: boolean;
  voiceCommandsEnabled: boolean;
  gestureSensitivity: number; // 1 to 10
  snapSensitivity: number; // 1 to 10
  penSensitivity: number; // 1 to 10
  autoAdvanceSeconds: number; // 0 = off
  highlightImportant: boolean;
  theme: 'dark' | 'light';
}

export interface PresentationSummary {
  overview: string;
  keyTakeaways: string[];
  topKeywords: string[];
  slideHighlights: { page: number; summary: string }[];
}
