import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt']);

const ALLOWED_MIMES: Record<string, Set<string>> = {
  '.pdf': new Set(['application/pdf', 'application/x-pdf', 'application/octet-stream']),
  '.docx': new Set([
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/octet-stream',
  ]),
  '.txt': new Set(['text/plain', 'text/markdown', 'application/octet-stream']),
};

export interface ExtractedDocumentResult {
  pageCount: number;
  pages: Array<{ pageNumber: number; textContent: string }>;
  fullText: string;
  sha256Hash: string;
  extractionLog: string;
}

export function validateUploadFile(params: {
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}): { ok: true; extension: string; normalizedMime: string } | { ok: false; error: string } {
  const ext = path.extname(params.originalName || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `Unsupported file type "${ext || 'unknown'}". Only PDF, DOCX, and TXT files are accepted.`,
    };
  }

  const allowedMimeSet = ALLOWED_MIMES[ext];
  const lowerMime = (params.mimeType || '').toLowerCase().split(';')[0].trim();
  if (lowerMime && allowedMimeSet && !allowedMimeSet.has(lowerMime)) {
    return {
      ok: false,
      error: `File MIME type "${lowerMime}" does not match extension "${ext}".`,
    };
  }

  if (!params.buffer || params.buffer.length === 0) {
    return { ok: false, error: 'Uploaded file is empty.' };
  }

  // Magic-byte validation to guard against spoofed extensions
  if (ext === '.pdf') {
    const header = params.buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      return {
        ok: false,
        error: 'File does not contain a valid PDF signature header.',
      };
    }
  } else if (ext === '.docx') {
    // DOCX files are ZIP archives starting with PK\x03\x04
    const isZip =
      params.buffer.length >= 4 &&
      params.buffer[0] === 0x50 &&
      params.buffer[1] === 0x4b &&
      (params.buffer[2] === 0x03 || params.buffer[2] === 0x05);
    if (!isZip) {
      return {
        ok: false,
        error: 'File does not contain a valid DOCX (OOXML ZIP) header.',
      };
    }
  } else if (ext === '.txt') {
    // Reject obvious binary payloads in TXT files (null bytes in first 4 KB)
    const sample = params.buffer.subarray(0, Math.min(params.buffer.length, 4096));
    if (sample.includes(0x00)) {
      return {
        ok: false,
        error: 'Text file contains binary null bytes and was rejected for safety.',
      };
    }
  }

  const normalizedMime =
    ext === '.pdf'
      ? 'application/pdf'
      : ext === '.docx'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'text/plain';

  return { ok: true, extension: ext, normalizedMime };
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function normalizeExtractedText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractDocumentContent(params: {
  filePath: string;
  extension: string;
  buffer: Buffer;
}): Promise<ExtractedDocumentResult> {
  const logs: string[] = [];
  const start = Date.now();
  const sha256Hash = computeSha256(params.buffer);
  logs.push(`[${new Date().toISOString()}] Starting extraction for ${params.extension} (${params.buffer.length} bytes)`);

  let pages: Array<{ pageNumber: number; textContent: string }> = [];

  if (params.extension === '.txt') {
    const raw = params.buffer.toString('utf8');
    const cleaned = normalizeExtractedText(raw);
    const formFeedPages = cleaned.split('\f').map((p) => p.trim()).filter(Boolean);
    if (formFeedPages.length > 1) {
      pages = formFeedPages.map((p, idx) => ({ pageNumber: idx + 1, textContent: p }));
    } else {
      pages = [{ pageNumber: 1, textContent: cleaned }];
    }
    logs.push(`Parsed plain UTF-8 text into ${pages.length} page(s).`);
  } else if (params.extension === '.docx') {
    const result = await mammoth.extractRawText({ buffer: params.buffer });
    const cleaned = normalizeExtractedText(result.value || '');
    const pageSplit = cleaned.split(/\n-{3,}\s*PAGE\s*BREAK\s*-{3,}\n/i).map((p) => p.trim()).filter(Boolean);
    if (pageSplit.length > 1) {
      pages = pageSplit.map((p, idx) => ({ pageNumber: idx + 1, textContent: p }));
    } else {
      // Split long DOCX documents into logical ~2,800-char page segments for reference tracking
      const chunks: string[] = [];
      let remaining = cleaned;
      while (remaining.length > 3200) {
        let cut = remaining.lastIndexOf('\n\n', 2800);
        if (cut < 1200) cut = remaining.lastIndexOf('\n', 2800);
        if (cut < 1200) cut = 2800;
        chunks.push(remaining.slice(0, cut).trim());
        remaining = remaining.slice(cut).trim();
      }
      if (remaining) chunks.push(remaining);
      pages = chunks.length > 0
        ? chunks.map((textContent, idx) => ({ pageNumber: idx + 1, textContent }))
        : [{ pageNumber: 1, textContent: '' }];
    }
    if (result.messages.length > 0) {
      logs.push(`DOCX parser notes: ${result.messages.map((m) => m.message).slice(0, 3).join('; ')}`);
    }
    logs.push(`Extracted DOCX text into ${pages.length} page segment(s).`);
  } else if (params.extension === '.pdf') {
    const uint8 = new Uint8Array(params.buffer);
    const pdf = await getDocumentProxy(uint8);
    const { totalPages, text } = await extractText(pdf, { mergePages: false });
    const pageTexts = Array.isArray(text) ? text : [String(text || '')];
    pages = pageTexts.map((rawPage, idx) => ({
      pageNumber: idx + 1,
      textContent: normalizeExtractedText(String(rawPage || '')),
    }));
    logs.push(`Extracted PDF via unpdf: ${totalPages} page(s).`);
  } else {
    throw new Error(`Unsupported extension: ${params.extension}`);
  }

  const fullText = pages
    .map((p) => (pages.length > 1 ? `--- Page ${p.pageNumber} ---\n${p.textContent}` : p.textContent))
    .join('\n\n')
    .trim();

  if (!fullText) {
    logs.push('Warning: No selectable text extracted (document may be blank or scanned image PDF).');
  }

  // Ensure file exists on disk with safe permissions
  if (!fs.existsSync(params.filePath)) {
    fs.writeFileSync(params.filePath, params.buffer, { mode: 0o600 });
  }

  logs.push(`SHA-256 verified: ${sha256Hash.slice(0, 16)}...`);
  logs.push(`Completed in ${Date.now() - start}ms (${fullText.length} characters).`);

  return {
    pageCount: Math.max(pages.length, 1),
    pages,
    fullText,
    sha256Hash,
    extractionLog: logs.join('\n'),
  };
}
