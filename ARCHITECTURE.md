# DOCWEAVE Architecture

DOCWEAVE separates **what a document means** from **how a document is encoded**. A single canonical model carries semantics; format adapters translate between that model and external representations. Editing, validation and conversion operate on the model, so they remain independent of any one file format.

This document is the contract for contributors. Implementation detail that changes often belongs beside the code; invariants and boundaries belong here.

---

## 1. Design principles

1. **Canonical model first.** All document processing converges on one typed representation. No HTML node, DOM object or format-specific attribute crosses into `model/`.
2. **Adapters are symmetric.** A format adapter both reads into the model and writes from it. Import and export share a round-trip contract.
3. **Diagnostics are part of the result.** Unknown or unsupported markup produces a structured warning and preserves text content. Content loss without a warning is treated as a defect.
4. **Operations are pure.** Editing functions clone the document and return a new value. Callers can compose, diff and persist results without hidden mutation.
5. **Boundaries are enforceable.** Each module has a single responsibility and a declared set of things it must not do. Dependency direction points toward `model/`, never away from it.
6. **Behavior is observed.** Tests assert emitted HTML, parsed structures, warning codes and CLI output — not just successful execution.

---

## 2. System map

```
        HTML text                 Canonical document              Consumers
   ┌─────────────────┐          ┌──────────────────┐        ┌────────────────┐
   │  html/parse.ts  │ ───────► │  model/          │ ◄───── │  editing/      │
   │  (parse5)       │          │  Document        │        │  validation/   │
   └─────────────────┘          │  Section         │        │  convert/      │
   ┌─────────────────┐          │  Block / Inline  │        │  cli/          │
   │ html/serialize.ts│ ◄────── │  TextStyle       │        └────────────────┘
   └─────────────────┘          └──────────────────┘
          ▲  ▲                           ▲
          │  └──── warnings ──────────────┘
          └──────── format registry (convert/)
```

Read path: `input text → adapter → Document + warnings → validation → consumer`.
Write path: `Document → adapter → output text + warnings → summary`.

```
docweave/
  bin/docweave.js        executable shim → dist/cli/main.js
  src/
    index.ts             public library API
    model/
      types.ts           canonical data contracts
      factory.ts         constructors, text extraction, statistics
    validation/
      validate.ts        schema validation and typed issues
    html/
      shared.ts          parse5 node helpers, warning collector, tag sets
      styles.ts          inline CSS parsing
      parse.ts           HTML → Document
      serialize.ts       Document → HTML
    convert/
      convert.ts         format registry, dispatch, summaries
    cli/
      main.ts            command parsing, reporting, exit codes
    editing/             planned: immutable editing operations
  tests/                 behavioral suites
  examples/              sample input and generated output
```

---

## 3. Module ownership

| Module | Owns | Guarantees |
| --- | --- | --- |
| `model/` | Document types, factories, plain-text extraction and statistics | Zero knowledge of HTML, DOM, files or CLI; plain serializable data |
| `validation/` | Structural checks over arbitrary values | Never throws; returns `{ severity, code, message, path }` issues; never mutates |
| `html/` | HTML import, export and format-specific diagnostics | HTML types never escape into `model/`; unsupported content is reported and its text retained |
| `editing/` | Transformations of the canonical model | Pure functions, format-independent, explicit errors for invalid locations |
| `convert/` | Format registry and conversion orchestration | Adapter dispatch, warning aggregation, output summaries; no format parsing of its own |
| `cli/` | Argument parsing, file I/O, reporting and exit codes | Contains no document-processing logic; delegates to the library API |

Dependencies point inward: `cli/ → convert/ → html/ → model/`, with `validation/` and `editing/` depending only on `model/`.

---

## 4. Canonical document model

The model is format-agnostic by construction: there are no HTML element names, attribute names or DOM node types in it.

```
Document
  schemaVersion: 1
  metadata: DocumentMetadata
  page: PageSettings
  sections: Section[]

Section
  id?, title?
  blocks: Block[]

Block = Heading | Paragraph | List | Table | Image

Heading            level (1-6), children: Inline[], alignment?, style?
Paragraph          children: Inline[], alignment?, style?
List               ordered, start?, items: ListItem[], alignment?
ListItem           children: Inline[], nested: List[]
Table              rows: TableRow[], caption?, alignment?
TableRow           cells: TableCell[]
TableCell          children: Inline[], header?, colSpan?, rowSpan?, alignment?
Image              image: ImageRef, alignment?

Inline = TextRun | Hyperlink | ImageRef

TextRun            text, style: TextStyle
Hyperlink          href, title?, children: Inline[], style?
ImageRef           src, alt, title?, width?, height?

TextStyle          bold?, italic?, underline?, fontFamily?, fontSize?, color?
Alignment          'left' | 'center' | 'right' | 'justify'
PageSettings       size?, width?, height?, marginTop?, marginRight?,
                   marginBottom?, marginLeft?
DocumentMetadata   title?, author?, subject?, description?, language?,
                   keywords?, created?, modified?
```

Semantics and invariants:

- **Composability.** Inline nodes nest: a hyperlink can contain multiple styled text runs, and images can appear inside or outside inline flow.
- **Explicit absence.** Optional fields distinguish an unspecified style from an explicitly disabled one (`bold: false` is not the same as omitting `bold`).
- **Measured values.** Font sizes and page dimensions are numbers in CSS pixels; named page sizes remain symbolic.
- **Plain data.** Every document is a JSON-compatible value, which makes persistence, diffing and validation direct.
- **Stable identity.** `schemaVersion` allows the validator to reject documents produced by incompatible schema revisions.

`factory.ts` supplies constructors (`createDocument`, `createParagraph`, `createHeading`, `createList`, `createTable`, `createTableCell`, `createTextRun`) plus `inlineText`, `blockText`, `countStats` and `cloneDocument`. Constructors never invent content; they only populate explicitly supplied fields.

---

## 5. HTML adapter

### 5.1 Import contract

`parseHtml(html: string): ParseResult`, where `ParseResult = { document: Document; warnings: ParseWarning[] }`.

- Uses `parse5` for spec-compliant parsing, including entity decoding, Unicode and recovery from malformed input.
- `onParseError` feeds parser diagnostics into the same warning channel as adapter diagnostics.
- Block collection groups adjacent inline content into paragraphs; whitespace-only text between blocks is layout, while whitespace inside inline content is content.
- Inline parsing merges adjacent text runs with identical styles, keeping the model compact without changing meaning.
- The HTML importer currently realizes headings, paragraphs, text, entities, line breaks and the basic emphasis tags, along with document title and language.
- Unsupported elements are lowered to their text content and reported with `unsupported-block` / `unsupported-inline` codes and, when available, source line and column.

`html/shared.ts` centralizes node predicates, attribute access, text extraction, tag classification and the `WarningCollector`. `html/styles.ts` parses inline CSS declarations into canonical style fields and flags properties that cannot yet be represented; it is the integration point for the styling work in the roadmap.

### 5.2 Export contract

`serializeHtml(document: Document): SerializeResult`, where `SerializeResult = { html: string; warnings: ParseWarning[] }`.

- Emits a complete document: doctype, `<html>`, `<head>` (charset, title), `<body>` and section blocks.
- Escapes `&`, `<` and `>` in text and additionally quotes in attribute values; Unicode characters pass through unchanged.
- Encodes newlines in text runs as `<br>` so line structure survives serialization.
- Renders bold, italic and underline through semantic HTML tags.
- Reports model features that cannot yet be expressed in HTML rather than dropping them quietly.

### 5.3 Round-trip contract

Two equalities define adapter correctness:

1. `parse(serialize(document))` is deeply equal to `document` for features the adapter supports.
2. `serialize(parse(html))` preserves all visible text content and reports anything it cannot represent structurally.

Round-trip tests exercise both directions with nested formatting, entities, Unicode and document metadata.

### 5.4 Diagnostics model

`ParseWarning` carries a stable `code`, a human-readable `message`, and optional `line`/`column`. `WarningCollector` de-duplicates repeated diagnostics and annotates repetition counts. Validation issues use a parallel shape with `severity`, `code`, `message` and a JSON-style `path`, so CLI and library consumers can present both uniformly.

---

## 6. Validation

`validateDocument(value: unknown): ValidationIssue[]` is total: it accepts arbitrary input, never throws and never mutates. It verifies the schema version, metadata and page settings, section and block shapes, heading levels, alignment values, inline node types, link targets, image references and table geometry (accounting for row and column spans). `hasErrors(issues)` provides a single decision point for commands and pipelines.

Validation is intentionally separate from import: a document can be constructed programmatically, loaded from JSON or produced by an adapter, and the same checks apply.

---

## 7. Editing layer

The editing layer is designed around pure transformations of a `Document`:

- `insertParagraph(document, sectionIndex, blockIndex, paragraph)`
- `removeBlock(document, sectionIndex, blockIndex)`
- `replaceBlockText(document, location, text)`
- `replaceText(document, search, replacement)`
- `applyStyle(document, location, stylePatch)`
- `insertTable(document, sectionIndex, blockIndex, table)`
- `updateMetadata(document, metadataPatch)`

Operations address content by section/block/inline indexes, clone through `structuredClone` and return a new document. Invalid locations raise explicit errors. Because the layer depends only on `model/`, the same operations can be applied to documents imported from any format. This module is part of the roadmap; its contract is fixed here so adapters and consumers can be built against it.

---

## 8. Conversion and format registry

`convert(input: string, from: string, to: string): ConvertResult` resolves reader and writer adapters by format name, runs them in sequence and returns:

```
ConvertResult
  output: string
  summary: { sections, blocks, headings, paragraphs, warnings, bytes }
  warnings: ParseWarning[]
```

`detectFormat(filename)` infers a format from an extension. `SUPPORTED_FORMATS` is the authoritative registry contents. A conversion outside the registry raises `UnsupportedFormatError` naming the supported formats; no empty or synthetic files are produced. Adding a format means implementing a read/write pair behind this registry — the model, editing layer and CLI remain unchanged.

---

## 9. Command-line interface

`src/cli/main.ts` exports `run(argv): number`, which returns a process exit code. The shim in `bin/docweave.js` translates that value into `process.exitCode`. Commands delegate all document work to the library API:

- `inspect` — metadata, statistics and a section/block tree with text previews, followed by warnings.
- `convert` — extension-based format detection, file I/O, conversion summary and warnings.
- `validate` — typed issues with paths, warnings and an error-driven exit code.

Argument errors, missing files and unknown commands are reported with usage guidance. The CLI remains thin by design: new document behavior belongs in a library module, not here.

---

## 10. Data flow example

`node bin/docweave.js convert input.html output.html`

1. CLI parses arguments and detects `html` from both extensions.
2. File contents are passed to `convert()`.
3. `parse5` builds a DOM; `html/parse.ts` produces a `Document` plus warnings.
4. `convert()` aggregates the serializer result, statistics and warnings.
5. CLI writes the HTML output and prints the summary and diagnostics.
6. Exit code reflects success or a reported failure.

---

## 11. Roadmap

Open work items, grouped by the module that owns them:

**`html/`**

- Lists (nested ordered/unordered), tables (spans, headers, captions), images, hyperlinks and alignment.
- Wire `styles.ts` into import/export so font family, size, color and text alignment round-trip.
- Metadata extraction beyond title/language and page settings through `@page` CSS.

**`editing/`**

- Implement the immutable operation set defined in section 7 with explicit location errors and tests for each operation.

**`validation/`**

- Extend issue coverage as adapters produce the full model; add cross-document consistency checks where formats require them.

**`convert/`**

- Add format adapters behind the registry, each with its own read/write pair, summaries and warning vocabulary.

**`cli/` and `tests/`**

- Additional inspection modes, format override flags and richer summaries.
- Grow the behavioral matrix with each adapter: parsing, serialization, nested structures, Unicode, malformed input and round-trip preservation.

---

## 12. Quality gates

Every change is expected to pass:

```sh
npm run typecheck
npm run build
npm test
npm start
```

Tests must assert observable output. Where a command changes what users see, the CLI output is inspected directly and defects are corrected before the change is considered complete.
