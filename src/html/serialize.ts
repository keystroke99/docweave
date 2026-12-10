/**
 * Minimal HTML exporter.
 *
 * Scope of this first slice: headings, paragraphs, text and the basic
 * bold/italic/underline styles. Unsupported content is reported as a warning;
 * see README for the remaining TODO work.
 */
import { blockText } from '../model/factory.js';
import type { Document, InlineNode, TextStyle } from '../model/types.js';
import { WarningCollector, type ParseWarning } from './shared.js';

export interface SerializeResult {
  html: string;
  warnings: ParseWarning[];
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttribute(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;');
}

function renderStyled(content: string, style: TextStyle): string {
  let result = content;
  if (style.underline === true) result = `<u>${result}</u>`;
  if (style.italic === true) result = `<em>${result}</em>`;
  if (style.bold === true) result = `<strong>${result}</strong>`;
  return result;
}

function renderInline(
  node: InlineNode,
  warnings: WarningCollector,
): string {
  switch (node.type) {
    case 'text': {
      for (const key of ['fontFamily', 'fontSize', 'color'] as const) {
        if (node.style[key] !== undefined) {
          warnings.addAt('unsupported-style', `${key} text styling is not serialized yet`);
        }
      }
      const text = escapeText(node.text).split('\n').join('<br>');
      return text.length === 0 ? '' : renderStyled(text, node.style);
    }
    case 'link':
      warnings.addAt('unsupported-inline', 'hyperlinks are not serialized yet; link text is preserved');
      return node.children.map((child) => renderInline(child, warnings)).join('');
    case 'image':
      warnings.addAt('unsupported-inline', 'images are not serialized yet; alt text is preserved');
      return escapeText(node.alt);
  }
}

/** Serialize a canonical document to a standalone HTML document. */
export function serializeHtml(document: Document): SerializeResult {
  const warnings = new WarningCollector();
  const lines: string[] = ['<!DOCTYPE html>'];
  const language = document.metadata.language;
  lines.push(`<html${language === undefined ? '' : ` lang="${escapeAttribute(language)}"`}>`);
  lines.push('<head>');
  lines.push('<meta charset="utf-8">');
  const title = document.metadata.title;
  if (title !== undefined) lines.push(`<title>${escapeText(title)}</title>`);
  lines.push('</head>');
  lines.push('<body>');

  for (const section of document.sections) {
    for (const block of section.blocks) {
      switch (block.type) {
        case 'heading': {
          const content = block.children.map((node) => renderInline(node, warnings)).join('');
          lines.push(`<h${block.level}>${content}</h${block.level}>`);
          break;
        }
        case 'paragraph': {
          const content = block.children.map((node) => renderInline(node, warnings)).join('');
          lines.push(`<p>${content}</p>`);
          break;
        }
        default: {
          warnings.addAt('unsupported-block', `${block.type} blocks are not serialized yet; text is preserved as a paragraph`);
          lines.push(`<p>${escapeText(blockText(block))}</p>`);
          break;
        }
      }
    }
  }

  lines.push('</body>');
  lines.push('</html>');
  return { html: `${lines.join('\n')}\n`, warnings: warnings.list() };
}
