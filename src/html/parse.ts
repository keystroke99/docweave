/**
 * Minimal HTML importer.
 *
 * Scope of this first slice: headings, paragraphs, plain text and the basic
 * bold/italic/underline tags. Everything else is reported as a warning and
 * its text content is preserved. See README for the remaining TODO work.
 */
import { parse } from 'parse5';
import {
  createDocument,
  createHeading,
  createParagraph,
  createTextRun,
} from '../model/factory.js';
import type {
  Block,
  Document,
  HeadingLevel,
  InlineNode,
  TextStyle,
} from '../model/types.js';
import {
  WarningCollector,
  childNodes,
  getAttr,
  isElement,
  isText,
  tagName,
  textContent,
  type HtmlElement,
  type HtmlNode,
  type ParseWarning,
} from './shared.js';

export interface ParseResult {
  document: Document;
  warnings: ParseWarning[];
}

const HEADING_LEVELS: Readonly<Record<string, HeadingLevel>> = {
  h1: 1, h2: 2, h3: 3, h4: 4, h5: 5, h6: 6,
};

function findElement(node: HtmlNode, name: string): HtmlElement | undefined {
  if (isElement(node) && node.tagName.toLowerCase() === name) return node;
  for (const child of childNodes(node)) {
    const found = findElement(child, name);
    if (found !== undefined) return found;
  }
  return undefined;
}

function addText(out: InlineNode[], text: string, style: TextStyle): void {
  if (text.length === 0) return;
  const previous = out.at(-1);
  if (previous?.type === 'text' &&
      JSON.stringify(previous.style) === JSON.stringify(style)) {
    previous.text += text;
    return;
  }
  out.push(createTextRun(text, style));
}

function parseInlines(
  nodes: readonly HtmlNode[],
  warnings: WarningCollector,
  style: TextStyle,
): InlineNode[] {
  const result: InlineNode[] = [];
  for (const node of nodes) {
    if (isText(node)) {
      addText(result, node.value, style);
      continue;
    }
    if (!isElement(node)) continue;

    const name = tagName(node) ?? '';
    switch (name) {
      case 'b':
      case 'strong':
        result.push(...parseInlines(childNodes(node), warnings, { ...style, bold: true }));
        break;
      case 'i':
      case 'em':
        result.push(...parseInlines(childNodes(node), warnings, { ...style, italic: true }));
        break;
      case 'u':
        result.push(...parseInlines(childNodes(node), warnings, { ...style, underline: true }));
        break;
      case 'br':
        addText(result, '\n', style);
        break;
      case 'span':
        result.push(...parseInlines(childNodes(node), warnings, style));
        break;
      default:
        warnings.add(
          'unsupported-inline',
          `<${name}> is not supported yet; its text content is preserved as plain text`,
          node.sourceCodeLocation,
        );
        result.push(...parseInlines(childNodes(node), warnings, style));
    }
  }
  return result;
}

/** Parse HTML into the canonical model. Always returns warnings alongside the document. */
export function parseHtml(html: string): ParseResult {
  const warnings = new WarningCollector();
  const root = parse(html, {
    sourceCodeLocationInfo: true,
    onParseError: (error) => {
      warnings.add('malformed-html', `HTML parse error: ${error.code}`, error);
    },
  });

  const head = findElement(root, 'head');
  const htmlElement = findElement(root, 'html');
  const title = head === undefined ? undefined : findElement(head, 'title');
  const language = htmlElement === undefined ? undefined : getAttr(htmlElement, 'lang');

  const body = findElement(root, 'body') ?? root;
  const blocks: Block[] = [];
  let pendingInlines: InlineNode[] = [];

  const flushInlines = (): void => {
    if (pendingInlines.length > 0) {
      blocks.push(createParagraph(pendingInlines));
      pendingInlines = [];
    }
  };

  for (const node of childNodes(body)) {
    if (isText(node)) {
      // Whitespace between block elements is layout, not document content.
      if (node.value.trim().length > 0) addText(pendingInlines, node.value, {});
      continue;
    }
    if (!isElement(node)) continue;

    const name = tagName(node) ?? '';
    const level = HEADING_LEVELS[name];
    if (level !== undefined) {
      flushInlines();
      blocks.push(createHeading(level, parseInlines(childNodes(node), warnings, {})));
      continue;
    }
    if (name === 'p') {
      flushInlines();
      blocks.push(createParagraph(parseInlines(childNodes(node), warnings, {})));
      continue;
    }

    flushInlines();
    warnings.add(
      'unsupported-block',
      `<${name}> is not supported yet; its text content is preserved as a paragraph`,
      node.sourceCodeLocation,
    );
    blocks.push(createParagraph(parseInlines(childNodes(node), warnings, {})));
  }
  flushInlines();

  const document: Document = createDocument([{ blocks }], {
    metadata: {
      ...(title === undefined ? {} : { title: textContent(title).trim() }),
      ...(language === undefined ? {} : { language }),
    },
  });
  return { document, warnings: warnings.list() };
}
