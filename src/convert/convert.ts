import { parseHtml } from '../html/parse.js';
import { serializeHtml } from '../html/serialize.js';
import type { ParseWarning } from '../html/shared.js';
import { countStats } from '../model/factory.js';

export const SUPPORTED_FORMATS = ['html'] as const;

export interface ConversionSummary {
  sections: number;
  blocks: number;
  headings: number;
  paragraphs: number;
  warnings: number;
  bytes: number;
}

export interface ConvertResult {
  output: string;
  summary: ConversionSummary;
  warnings: ParseWarning[];
}

export class UnsupportedFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsupportedFormatError';
  }
}

/** Infer a format name from a file extension. */
export function detectFormat(filename: string): string | undefined {
  const dot = filename.lastIndexOf('.');
  if (dot < 0) return undefined;
  const extension = filename.slice(dot + 1).toLowerCase();
  return extension === 'html' || extension === 'htm' ? 'html' : undefined;
}

/**
 * Convert text between registered formats. Only HTML is implemented; other
 * formats fail explicitly instead of producing placeholder output.
 */
export function convert(input: string, from: string, to: string): ConvertResult {
  if (from !== 'html' || to !== 'html') {
    throw new UnsupportedFormatError(
      `unsupported conversion "${from}" -> "${to}"; supported formats: ${SUPPORTED_FORMATS.join(', ')} (PDF/DOCX are TODO)`,
    );
  }

  const parsed = parseHtml(input);
  const serialized = serializeHtml(parsed.document);
  const stats = countStats(parsed.document);
  return {
    output: serialized.html,
    summary: {
      sections: stats.sections,
      blocks: stats.blocks,
      headings: stats.headings,
      paragraphs: stats.paragraphs,
      warnings: parsed.warnings.length + serialized.warnings.length,
      bytes: Buffer.byteLength(serialized.html, 'utf8'),
    },
    warnings: [...parsed.warnings, ...serialized.warnings],
  };
}
