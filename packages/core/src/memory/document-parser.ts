export interface ParsedUploadedDocument {
  title: string;
  content: string;
  mimeType: string;
  byteSize: number;
}

const MAX_UPLOAD_BYTES = 1_500_000;

const ALLOWED_TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'json',
  'csv',
  'log',
  'yaml',
  'yml',
  'ts',
  'tsx',
  'js',
  'jsx',
  'py',
  'kt',
  'sql',
  'html',
  'xml',
]);

export class DocumentParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DocumentParseError';
  }
}

export function parseUploadedDocument(params: {
  filename: string;
  mimeType?: string;
  bytes: Uint8Array;
}): ParsedUploadedDocument {
  const filename = params.filename.trim() || 'uploaded-document.txt';
  if (params.bytes.byteLength === 0) {
    throw new DocumentParseError('Uploaded file is empty.');
  }
  if (params.bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new DocumentParseError(
      `File exceeds maximum allowed size (${MAX_UPLOAD_BYTES.toLocaleString()} bytes).`
    );
  }

  const ext = filename.includes('.') ? filename.split('.').pop()!.toLowerCase() : '';
  const mime = (params.mimeType || 'text/plain').toLowerCase();
  const isTextMime =
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/javascript';

  if (!ALLOWED_TEXT_EXTENSIONS.has(ext) && !isTextMime) {
    throw new DocumentParseError(
      `Unsupported document format '${ext || mime}'. Supported formats: txt, md, json, csv, log, yaml, code files.`
    );
  }

  // Detect NUL bytes indicating binary content masquerading as text
  for (let i = 0; i < Math.min(params.bytes.byteLength, 2048); i++) {
    if (params.bytes[i] === 0) {
      throw new DocumentParseError('Binary file content is not supported for text indexing.');
    }
  }

  let decoded = new TextDecoder('utf-8', { fatal: false }).decode(params.bytes).trim();
  if (!decoded) {
    throw new DocumentParseError('Uploaded file contained no readable text.');
  }

  if (ext === 'json' || mime === 'application/json') {
    try {
      const parsed = JSON.parse(decoded);
      decoded = JSON.stringify(parsed, null, 2);
    } catch {
      // Keep original text if JSON is slightly relaxed/JSONL
    }
  }

  const cleanTitle = filename.replace(/\.[^/.]+$/, '').trim() || filename;
  return {
    title: cleanTitle.slice(0, 140),
    content: decoded,
    mimeType: params.mimeType || (ext === 'md' ? 'text/markdown' : 'text/plain'),
    byteSize: params.bytes.byteLength,
  };
}
