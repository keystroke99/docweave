import type { DefaultTreeAdapterTypes } from 'parse5';
import type { Alignment } from '../model/types.js';

export type HtmlNode = DefaultTreeAdapterTypes.Node;
export type HtmlElement = DefaultTreeAdapterTypes.Element;

export interface ParseWarning {
  code: string;
  message: string;
  line?: number;
  column?: number;
}

interface SourceLocation {
  startLine?: number;
  startCol?: number;
}

/**
 * Collects warnings, de-duplicating repeated ones. Unsupported content is
 * always preserved where possible and reported instead of being dropped
 * silently.
 */
export class WarningCollector {
  private readonly entries = new Map<string, { warning: ParseWarning; count: number }>();

  add(code: string, message: string, location?: SourceLocation | null): void {
    const line = location?.startLine;
    const column = location?.startCol;
    const key = `${code}|${message}|${line ?? ''}:${column ?? ''}`;
    const existing = this.entries.get(key);
    if (existing) {
      existing.count += 1;
      return;
    }
    const warning: ParseWarning = { code, message };
    if (line !== undefined) warning.line = line;
    if (column !== undefined) warning.column = column;
    this.entries.set(key, { warning, count: 1 });
  }

  addAt(code: string, message: string, line?: number, column?: number): void {
    this.add(code, message, { startLine: line, startCol: column });
  }

  list(): ParseWarning[] {
    return [...this.entries.values()].map(({ warning, count }) =>
      count > 1
        ? { ...warning, message: `${warning.message} (repeated ${count} times)` }
        : { ...warning },
    );
  }
}

export function isElement(node: HtmlNode): node is HtmlElement {
  return 'tagName' in node;
}

export function isText(node: HtmlNode): node is DefaultTreeAdapterTypes.TextNode {
  return node.nodeName === '#text';
}

export function childNodes(node: HtmlNode): HtmlNode[] {
  return 'childNodes' in node ? node.childNodes : [];
}

export function tagName(node: HtmlNode): string | undefined {
  return isElement(node) ? node.tagName.toLowerCase() : undefined;
}

export function getAttr(element: HtmlElement, name: string): string | undefined {
  const lower = name.toLowerCase();
  return element.attrs.find((attribute) => attribute.name.toLowerCase() === lower)?.value;
}

export function textContent(node: HtmlNode): string {
  if (isText(node)) return node.value;
  let result = '';
  for (const child of childNodes(node)) result += textContent(child);
  return result;
}

export const HEADING_TAGS: ReadonlySet<string> = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
]);

export const BLOCK_TAGS: ReadonlySet<string> = new Set([
  ...HEADING_TAGS,
  'address', 'article', 'aside', 'blockquote', 'div', 'dl', 'dt', 'dd',
  'fieldset', 'figcaption', 'figure', 'footer', 'form', 'header', 'hr',
  'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul',
]);

/**
 * Warn about attributes whose meaning cannot be represented in the canonical
 * model. `id`, inline styles, data-* and aria-* are intentionally exempt.
 */
export function checkAttributes(
  element: HtmlElement,
  supported: readonly string[],
  warnings: WarningCollector,
): void {
  for (const attribute of element.attrs) {
    const name = attribute.name.toLowerCase();
    if (supported.includes(name) || name === 'style' || name === 'id' ||
        name.startsWith('data-') || name.startsWith('aria-')) {
      continue;
    }
    if (name === 'class') {
      warnings.add(
        'unresolved-class',
        `<${element.tagName.toLowerCase()}> class="${attribute.value}": external CSS is not resolved; only inline styles and presentational tags are applied`,
        element.sourceCodeLocation,
      );
      continue;
    }
    warnings.add(
      'unsupported-attribute',
      `<${element.tagName.toLowerCase()}> attribute "${name}" is not represented in the canonical model`,
      element.sourceCodeLocation,
    );
  }
}

export function parseAlignment(value: string | undefined): Alignment | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'left' || normalized === 'center' ||
      normalized === 'right' || normalized === 'justify') {
    return normalized;
  }
  return undefined;
}

export function parsePositiveInt(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export function parsePixelLength(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const match = /^\s*(\d+(?:\.\d+)?)\s*(px)?\s*$/i.exec(value);
  if (match?.[1] === undefined) return undefined;
  const number = Number(match[1]);
  return Number.isFinite(number) ? number : undefined;
}
