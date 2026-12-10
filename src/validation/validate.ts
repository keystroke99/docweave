import type { Alignment, ImageRef } from '../model/types.js';

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  severity: ValidationSeverity;
  code: string;
  message: string;
  path: string;
}

const ALIGNMENTS: readonly Alignment[] = ['left', 'center', 'right', 'justify'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionalString(
  issues: ValidationIssue[],
  value: unknown,
  path: string,
  name: string,
): void {
  if (value !== undefined && typeof value !== 'string') {
    issues.push({
      severity: 'error',
      code: 'invalid-type',
      message: `${name} must be a string`,
      path,
    });
  }
}

function isOptionalNumber(
  issues: ValidationIssue[],
  value: unknown,
  path: string,
  name: string,
  minimum = 0,
): void {
  if (value === undefined) return;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum) {
    issues.push({
      severity: 'error',
      code: 'invalid-number',
      message: `${name} must be a finite number >= ${minimum}`,
      path,
    });
  }
}

function validateStyle(
  style: unknown,
  path: string,
  issues: ValidationIssue[],
): void {
  if (style === undefined) return;
  if (!isRecord(style)) {
    issues.push({
      severity: 'error',
      code: 'invalid-style',
      message: 'style must be an object',
      path,
    });
    return;
  }
  for (const key of ['bold', 'italic', 'underline'] as const) {
    if (style[key] !== undefined && typeof style[key] !== 'boolean') {
      issues.push({
        severity: 'error',
        code: 'invalid-type',
        message: `style.${key} must be a boolean`,
        path: `${path}.${key}`,
      });
    }
  }
  isOptionalString(issues, style.fontFamily, `${path}.fontFamily`, 'fontFamily');
  isOptionalString(issues, style.color, `${path}.color`, 'color');
  isOptionalNumber(issues, style.fontSize, `${path}.fontSize`, 'fontSize', 1);
}

function validateAlignment(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
): void {
  if (value !== undefined && !ALIGNMENTS.includes(value as Alignment)) {
    issues.push({
      severity: 'error',
      code: 'invalid-alignment',
      message: `alignment must be one of: ${ALIGNMENTS.join(', ')}`,
      path,
    });
  }
}

function validateImage(
  image: ImageRef,
  path: string,
  issues: ValidationIssue[],
): void {
  if (typeof image.src !== 'string' || image.src.length === 0) {
    issues.push({ severity: 'error', code: 'missing-src', message: 'image must have a non-empty src', path: `${path}.src` });
  }
  if (typeof image.alt !== 'string') {
    issues.push({ severity: 'error', code: 'invalid-type', message: 'image must have a string alt', path: `${path}.alt` });
  }
  isOptionalString(issues, image.title, `${path}.title`, 'image title');
  isOptionalNumber(issues, image.width, `${path}.width`, 'image width', 1);
  isOptionalNumber(issues, image.height, `${path}.height`, 'image height', 1);
}

function validateInlines(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
): void {
  if (!Array.isArray(value)) {
    issues.push({
      severity: 'error',
      code: 'invalid-type',
      message: 'children must be an array of inline nodes',
      path,
    });
    return;
  }
  value.forEach((node, index) => {
    const nodePath = `${path}[${index}]`;
    if (!isRecord(node)) {
      issues.push({ severity: 'error', code: 'invalid-type', message: 'inline node must be an object', path: nodePath });
      return;
    }
    switch (node.type) {
      case 'text':
        if (typeof node.text !== 'string') {
          issues.push({ severity: 'error', code: 'invalid-type', message: 'text run must have a string text', path: `${nodePath}.text` });
        }
        validateStyle(node.style, `${nodePath}.style`, issues);
        break;
      case 'link':
        if (typeof node.href !== 'string' || node.href.length === 0) {
          issues.push({ severity: 'error', code: 'missing-href', message: 'link must have a non-empty href', path: `${nodePath}.href` });
        }
        isOptionalString(issues, node.title, `${nodePath}.title`, 'link title');
        validateStyle(node.style, `${nodePath}.style`, issues);
        validateInlines(node.children, `${nodePath}.children`, issues);
        break;
      case 'image':
        validateImage(node as unknown as ImageRef, nodePath, issues);
        break;
      default:
        issues.push({
          severity: 'error',
          code: 'unknown-inline',
          message: `unknown inline node type: ${String(node.type)}`,
          path: `${nodePath}.type`,
        });
    }
  });
}

function validateBlock(
  block: unknown,
  path: string,
  issues: ValidationIssue[],
): void {
  if (!isRecord(block)) {
    issues.push({ severity: 'error', code: 'invalid-type', message: 'block must be an object', path });
    return;
  }
  validateAlignment(block.alignment, `${path}.alignment`, issues);
  validateStyle(block.style, `${path}.style`, issues);

  switch (block.type) {
    case 'heading':
      if (typeof block.level !== 'number' || !Number.isInteger(block.level) || block.level < 1 || block.level > 6) {
        issues.push({ severity: 'error', code: 'invalid-heading-level', message: 'heading level must be an integer from 1 to 6', path: `${path}.level` });
      }
      validateInlines(block.children, `${path}.children`, issues);
      break;
    case 'paragraph':
      validateInlines(block.children, `${path}.children`, issues);
      break;
    case 'list':
      if (typeof block.ordered !== 'boolean') {
        issues.push({ severity: 'error', code: 'invalid-type', message: 'list.ordered must be a boolean', path: `${path}.ordered` });
      }
      isOptionalNumber(issues, block.start, `${path}.start`, 'list start', 0);
      if (!Array.isArray(block.items)) {
        issues.push({ severity: 'error', code: 'invalid-type', message: 'list.items must be an array', path: `${path}.items` });
        break;
      }
      block.items.forEach((item, itemIndex) => {
        const itemPath = `${path}.items[${itemIndex}]`;
        if (!isRecord(item)) {
          issues.push({ severity: 'error', code: 'invalid-type', message: 'list item must be an object', path: itemPath });
          return;
        }
        validateInlines(item.children, `${itemPath}.children`, issues);
        if (item.nested !== undefined) {
          if (!Array.isArray(item.nested)) {
            issues.push({ severity: 'error', code: 'invalid-type', message: 'nested lists must be an array', path: `${itemPath}.nested` });
          } else {
            item.nested.forEach((nested, nestedIndex) => {
              validateBlock(nested, `${itemPath}.nested[${nestedIndex}]`, issues);
            });
          }
        }
      });
      break;
    case 'table':
      isOptionalString(issues, block.caption, `${path}.caption`, 'table caption');
      if (!Array.isArray(block.rows)) {
        issues.push({ severity: 'error', code: 'invalid-type', message: 'table.rows must be an array', path: `${path}.rows` });
        break;
      }
      validateTableRows(block.rows, path, issues);
      break;
    case 'image':
      validateImage(block.image as ImageRef, `${path}.image`, issues);
      break;
    default:
      issues.push({
        severity: 'error',
        code: 'unknown-block',
        message: `unknown block type: ${String(block.type)}`,
        path: `${path}.type`,
      });
  }
}

function validateTableRows(
  rows: unknown[],
  path: string,
  issues: ValidationIssue[],
): void {
  const occupied = new Map<number, Set<number>>();
  let expectedWidth: number | undefined;

  rows.forEach((row, rowIndex) => {
    const rowPath = `${path}.rows[${rowIndex}]`;
    if (!isRecord(row) || !Array.isArray(row.cells)) {
      issues.push({ severity: 'error', code: 'invalid-type', message: 'table row must have a cells array', path: rowPath });
      return;
    }
    const taken = occupied.get(rowIndex) ?? new Set<number>();
    let column = 0;
    for (const [cellIndex, cell] of row.cells.entries()) {
      const cellPath = `${rowPath}.cells[${cellIndex}]`;
      if (!isRecord(cell)) {
        issues.push({ severity: 'error', code: 'invalid-type', message: 'table cell must be an object', path: cellPath });
        continue;
      }
      validateAlignment(cell.alignment, `${cellPath}.alignment`, issues);
      if (cell.header !== undefined && typeof cell.header !== 'boolean') {
        issues.push({ severity: 'error', code: 'invalid-type', message: 'table cell header must be a boolean', path: `${cellPath}.header` });
      }
      isOptionalNumber(issues, cell.colSpan, `${cellPath}.colSpan`, 'colSpan', 1);
      isOptionalNumber(issues, cell.rowSpan, `${cellPath}.rowSpan`, 'rowSpan', 1);
      validateInlines(cell.children, `${cellPath}.children`, issues);

      const colSpan = typeof cell.colSpan === 'number' ? cell.colSpan : 1;
      const rowSpan = typeof cell.rowSpan === 'number' ? cell.rowSpan : 1;
      while (taken.has(column)) column += 1;
      for (let c = column; c < column + colSpan; c += 1) taken.add(c);
      for (let r = rowIndex + 1; r < rowIndex + rowSpan; r += 1) {
        const later = occupied.get(r) ?? new Set<number>();
        for (let c = column; c < column + colSpan; c += 1) later.add(c);
        occupied.set(r, later);
      }
      column += colSpan;
    }
    occupied.set(rowIndex, taken);
    if (expectedWidth === undefined) expectedWidth = column;
    else if (column !== expectedWidth) {
      issues.push({
        severity: 'warning',
        code: 'table-ragged',
        message: `table row has width ${column}, expected ${expectedWidth}`,
        path: rowPath,
      });
    }
  });
}

/** Validate any parsed value as a canonical document. Never throws. */
export function validateDocument(value: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(value)) {
    return [{ severity: 'error', code: 'invalid-root', message: 'document must be an object', path: '$' }];
  }
  if (value.schemaVersion !== 1) {
    issues.push({
      severity: 'error',
      code: 'unsupported-version',
      message: 'schemaVersion must be 1',
      path: '$.schemaVersion',
    });
  }

  const metadata = value.metadata;
  if (!isRecord(metadata)) {
    issues.push({ severity: 'error', code: 'invalid-type', message: 'metadata must be an object', path: '$.metadata' });
  } else {
    for (const key of ['title', 'author', 'subject', 'description', 'language', 'created', 'modified'] as const) {
      isOptionalString(issues, metadata[key], `$.metadata.${key}`, key);
    }
    if (metadata.keywords !== undefined) {
      if (!Array.isArray(metadata.keywords) || metadata.keywords.some((keyword) => typeof keyword !== 'string')) {
        issues.push({ severity: 'error', code: 'invalid-type', message: 'metadata.keywords must be an array of strings', path: '$.metadata.keywords' });
      }
    }
  }

  const page = value.page;
  if (!isRecord(page)) {
    issues.push({ severity: 'error', code: 'invalid-type', message: 'page must be an object', path: '$.page' });
  } else {
    if (page.size !== undefined && !['A4', 'Letter', 'Legal', 'custom'].includes(String(page.size))) {
      issues.push({ severity: 'error', code: 'invalid-page-size', message: 'page.size must be A4, Letter, Legal or custom', path: '$.page.size' });
    }
    for (const key of ['width', 'height', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft'] as const) {
      isOptionalNumber(issues, page[key], `$.page.${key}`, key);
    }
  }

  if (!Array.isArray(value.sections)) {
    issues.push({ severity: 'error', code: 'invalid-type', message: 'sections must be an array', path: '$.sections' });
    return issues;
  }
  if (value.sections.length === 0) {
    issues.push({ severity: 'warning', code: 'no-sections', message: 'document has no sections', path: '$.sections' });
  }
  const seenIds = new Set<string>();
  value.sections.forEach((section, sectionIndex) => {
    const sectionPath = `$.sections[${sectionIndex}]`;
    if (!isRecord(section)) {
      issues.push({ severity: 'error', code: 'invalid-type', message: 'section must be an object', path: sectionPath });
      return;
    }
    isOptionalString(issues, section.id, `${sectionPath}.id`, 'section id');
    isOptionalString(issues, section.title, `${sectionPath}.title`, 'section title');
    if (typeof section.id === 'string' && section.id.length > 0) {
      if (seenIds.has(section.id)) {
        issues.push({ severity: 'warning', code: 'duplicate-section-id', message: `duplicate section id: ${section.id}`, path: `${sectionPath}.id` });
      }
      seenIds.add(section.id);
    }
    if (!Array.isArray(section.blocks)) {
      issues.push({ severity: 'error', code: 'invalid-type', message: 'section.blocks must be an array', path: `${sectionPath}.blocks` });
      return;
    }
    section.blocks.forEach((block, blockIndex) => {
      validateBlock(block, `${sectionPath}.blocks[${blockIndex}]`, issues);
    });
  });

  return issues;
}

export function hasErrors(issues: readonly ValidationIssue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}
