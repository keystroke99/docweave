import type {
  Alignment,
  Block,
  Document,
  DocumentMetadata,
  HeadingBlock,
  HeadingLevel,
  InlineNode,
  ListBlock,
  PageSettings,
  ParagraphBlock,
  Section,
  TableBlock,
  TableCell,
  TableRow,
  TextRun,
  TextStyle,
} from './types.js';

export function createTextRun(text: string, style: TextStyle = {}): TextRun {
  return { type: 'text', text, style: { ...style } };
}

export function createParagraph(
  children: InlineNode[] = [],
  options: { alignment?: Alignment; style?: TextStyle } = {},
): ParagraphBlock {
  const block: ParagraphBlock = { type: 'paragraph', children };
  if (options.alignment !== undefined) block.alignment = options.alignment;
  if (options.style !== undefined) block.style = { ...options.style };
  return block;
}

export function createHeading(
  level: HeadingLevel,
  children: InlineNode[] = [],
  options: { alignment?: Alignment; style?: TextStyle } = {},
): HeadingBlock {
  const block: HeadingBlock = { type: 'heading', level, children };
  if (options.alignment !== undefined) block.alignment = options.alignment;
  if (options.style !== undefined) block.style = { ...options.style };
  return block;
}

export function createList(
  ordered: boolean,
  items: ListBlock['items'] = [],
  options: { start?: number; alignment?: Alignment } = {},
): ListBlock {
  const block: ListBlock = { type: 'list', ordered, items };
  if (options.start !== undefined) block.start = options.start;
  if (options.alignment !== undefined) block.alignment = options.alignment;
  return block;
}

export function createTableCell(children: InlineNode[] = [], options: {
  header?: boolean;
  colSpan?: number;
  rowSpan?: number;
  alignment?: Alignment;
} = {}): TableCell {
  const cell: TableCell = { children };
  if (options.header !== undefined) cell.header = options.header;
  if (options.colSpan !== undefined) cell.colSpan = options.colSpan;
  if (options.rowSpan !== undefined) cell.rowSpan = options.rowSpan;
  if (options.alignment !== undefined) cell.alignment = options.alignment;
  return cell;
}

export function createTable(rows: TableRow[] = [], options: {
  caption?: string;
  alignment?: Alignment;
} = {}): TableBlock {
  const block: TableBlock = { type: 'table', rows };
  if (options.caption !== undefined) block.caption = options.caption;
  if (options.alignment !== undefined) block.alignment = options.alignment;
  return block;
}

export function createDocument(sections: Section[] = [], options: {
  metadata?: DocumentMetadata;
  page?: PageSettings;
} = {}): Document {
  return {
    schemaVersion: 1,
    metadata: { ...(options.metadata ?? {}) },
    page: { ...(options.page ?? {}) },
    sections: sections.length > 0 ? sections : [{ blocks: [] }],
  };
}

export function cloneDocument(document: Document): Document {
  return structuredClone(document);
}

/** Plain text of inline nodes, used for titles, summaries and warnings. */
export function inlineText(nodes: readonly InlineNode[]): string {
  let result = '';
  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        result += node.text;
        break;
      case 'link':
        result += inlineText(node.children);
        break;
      case 'image':
        result += node.alt;
        break;
    }
  }
  return result;
}

export function blockText(block: Block): string {
  switch (block.type) {
    case 'heading':
    case 'paragraph':
      return inlineText(block.children);
    case 'list':
      return block.items.map((item) => inlineText(item.children)).join(' ');
    case 'table':
      return block.rows
        .map((row) => row.cells.map((cell) => inlineText(cell.children)).join(' | '))
        .join(' ');
    case 'image':
      return block.image.alt;
  }
}

export interface DocumentStats {
  sections: number;
  blocks: number;
  headings: number;
  paragraphs: number;
  lists: number;
  tables: number;
  images: number;
  links: number;
  characters: number;
}

export function countStats(document: Document): DocumentStats {
  const stats: DocumentStats = {
    sections: document.sections.length,
    blocks: 0,
    headings: 0,
    paragraphs: 0,
    lists: 0,
    tables: 0,
    images: 0,
    links: 0,
    characters: 0,
  };

  const countInlines = (nodes: readonly InlineNode[]): void => {
    for (const node of nodes) {
      if (node.type === 'link') {
        stats.links += 1;
        countInlines(node.children);
      } else if (node.type === 'image') {
        stats.images += 1;
      } else {
        stats.characters += node.text.length;
      }
    }
  };

  for (const section of document.sections) {
    for (const block of section.blocks) {
      stats.blocks += 1;
      switch (block.type) {
        case 'heading':
          stats.headings += 1;
          countInlines(block.children);
          break;
        case 'paragraph':
          stats.paragraphs += 1;
          countInlines(block.children);
          break;
        case 'list':
          stats.lists += 1;
          for (const item of block.items) countInlines(item.children);
          break;
        case 'table':
          stats.tables += 1;
          for (const row of block.rows) {
            for (const cell of row.cells) countInlines(cell.children);
          }
          break;
        case 'image':
          stats.images += 1;
          break;
      }
    }
  }
  return stats;
}
