// TODO: wire this CSS style parser into the HTML importer when styled
// paragraphs/runs are implemented (see README roadmap).
import type { Alignment, TextStyle } from '../model/types.js';
import { getAttr, parseAlignment, type HtmlElement, type WarningCollector } from './shared.js';

export interface ParsedStyle {
  text: Partial<TextStyle>;
  alignment?: Alignment;
}

const KNOWN_PROPERTIES = new Set([
  'font-family', 'font-size', 'color', 'font-weight', 'font-style',
  'text-decoration', 'text-decoration-line', 'text-align',
]);

function parseFontSize(raw: string, element: HtmlElement, warnings: WarningCollector): number | undefined {
  const match = /^(\d+(?:\.\d+)?)\s*(px|pt|em|rem|%)?$/i.exec(raw.trim());
  if (!match || match[1] === undefined) {
    warnings.add('invalid-style', `invalid font-size value "${raw}"`, element.sourceCodeLocation);
    return undefined;
  }
  const value = Number(match[1]);
  const unit = (match[2] ?? 'px').toLowerCase();
  switch (unit) {
    case 'px': return value;
    case 'pt': return Math.round(value * (96 / 72) * 100) / 100;
    case 'em':
    case 'rem': return Math.round(value * 16 * 100) / 100;
    default:
      warnings.add('unsupported-style', `font-size unit "${unit}" is not supported; use px or pt`, element.sourceCodeLocation);
      return undefined;
  }
}

function parseFontFamily(raw: string): string {
  return raw
    .split(',')
    .map((part) => part.trim().replace(/^["']|["']$/g, ''))
    .filter((part) => part.length > 0)
    .join(', ');
}

/** Parses the inline `style` attribute into canonical style fields. */
export function parseElementStyle(element: HtmlElement, warnings: WarningCollector): ParsedStyle {
  const result: ParsedStyle = { text: {} };
  const styleAttribute = getAttr(element, 'style');
  if (styleAttribute === undefined) return result;

  for (const declaration of styleAttribute.split(';')) {
    const separator = declaration.indexOf(':');
    if (separator < 0) {
      if (declaration.trim().length > 0) {
        warnings.add('invalid-style', `malformed CSS declaration "${declaration.trim()}"`, element.sourceCodeLocation);
      }
      continue;
    }
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const value = declaration.slice(separator + 1).trim();
    if (!KNOWN_PROPERTIES.has(property)) {
      warnings.add('unsupported-style', `CSS property "${property}" is not represented in the canonical model`, element.sourceCodeLocation);
      continue;
    }
    switch (property) {
      case 'font-family':
        result.text.fontFamily = parseFontFamily(value);
        break;
      case 'font-size': {
        const size = parseFontSize(value, element, warnings);
        if (size !== undefined) result.text.fontSize = size;
        break;
      }
      case 'color':
        result.text.color = value;
        break;
      case 'font-weight': {
        const weight = /^(\d+)$/.exec(value);
        if (value === 'bold' || value === 'bolder' || (weight !== null && Number(weight[1]) >= 600)) {
          result.text.bold = true;
        } else if (value === 'normal' || value === 'lighter' || weight !== null) {
          result.text.bold = false;
        } else {
          warnings.add('invalid-style', `invalid font-weight value "${value}"`, element.sourceCodeLocation);
        }
        break;
      }
      case 'font-style':
        if (value === 'italic' || value === 'oblique') result.text.italic = true;
        else if (value === 'normal') result.text.italic = false;
        else warnings.add('invalid-style', `invalid font-style value "${value}"`, element.sourceCodeLocation);
        break;
      case 'text-decoration':
      case 'text-decoration-line':
        if (value === 'none') result.text.underline = false;
        else if (value.includes('underline')) result.text.underline = true;
        break;
      case 'text-align': {
        const alignment = parseAlignment(value);
        if (alignment !== undefined) result.alignment = alignment;
        else warnings.add('invalid-style', `invalid text-align value "${value}"`, element.sourceCodeLocation);
        break;
      }
    }
  }
  return result;
}

export function mergeTextStyle(base: TextStyle, patch: Partial<TextStyle>): TextStyle {
  return { ...base, ...patch };
}
