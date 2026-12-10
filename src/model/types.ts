/**
 * Canonical document representation.
 *
 * This module deliberately has no dependency on HTML, DOM or any other input
 * format. Format adapters translate to and from these types.
 */

export type Alignment = 'left' | 'center' | 'right' | 'justify';
export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

/** Inline character formatting. Units for fontSize are CSS pixels. */
export interface TextStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontFamily?: string;
  fontSize?: number;
  color?: string;
}

export interface TextRun {
  type: 'text';
  text: string;
  style: TextStyle;
}

export interface Hyperlink {
  type: 'link';
  href: string;
  title?: string;
  children: InlineNode[];
  style?: TextStyle;
}

export interface ImageRef {
  type: 'image';
  src: string;
  alt: string;
  title?: string;
  width?: number;
  height?: number;
}

export type InlineNode = TextRun | Hyperlink | ImageRef;

export interface HeadingBlock {
  type: 'heading';
  level: HeadingLevel;
  children: InlineNode[];
  alignment?: Alignment;
  style?: TextStyle;
}

export interface ParagraphBlock {
  type: 'paragraph';
  children: InlineNode[];
  alignment?: Alignment;
  style?: TextStyle;
}

export interface ListItem {
  children: InlineNode[];
  nested: ListBlock[];
}

export interface ListBlock {
  type: 'list';
  ordered: boolean;
  start?: number;
  items: ListItem[];
  alignment?: Alignment;
}

export interface TableCell {
  children: InlineNode[];
  header?: boolean;
  colSpan?: number;
  rowSpan?: number;
  alignment?: Alignment;
}

export interface TableRow {
  cells: TableCell[];
}

export interface TableBlock {
  type: 'table';
  rows: TableRow[];
  caption?: string;
  alignment?: Alignment;
}

/** A standalone image (an image with no surrounding inline content). */
export interface ImageBlock {
  type: 'image';
  image: ImageRef;
  alignment?: Alignment;
}

export type Block =
  | HeadingBlock
  | ParagraphBlock
  | ListBlock
  | TableBlock
  | ImageBlock;

export interface Section {
  id?: string;
  title?: string;
  blocks: Block[];
}

export interface PageSettings {
  /** Named page size, or 'custom' when width/height are given. */
  size?: 'A4' | 'Letter' | 'Legal' | 'custom';
  /** Page dimensions in CSS pixels (used for custom sizes). */
  width?: number;
  height?: number;
  /** Margins in CSS pixels. */
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;
}

export interface DocumentMetadata {
  title?: string;
  author?: string;
  subject?: string;
  description?: string;
  language?: string;
  keywords?: string[];
  created?: string;
  modified?: string;
}

export interface Document {
  schemaVersion: 1;
  metadata: DocumentMetadata;
  page: PageSettings;
  sections: Section[];
}
