# DOCWEAVE

*A modular document processing and conversion engine.*

DOCWEAVE is a TypeScript engine for reading, transforming, validating and writing documents through a single, format-independent canonical model. HTML is the active format adapter; the conversion registry is designed to carry additional formats without changing the document model or the editing layer.

For the design rationale, module boundaries and data contracts, see [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Why DOCWEAVE

- **One model, many formats.** Documents, sections, blocks, inline nodes, styles and page settings are described once, independently of any markup language.
- **Diagnostics by design.** Import and export return structured warnings alongside their output; unsupported markup is preserved as text rather than silently discarded.
- **Strict by default.** TypeScript strict mode, small focused modules and explicit interfaces keep the boundaries between parsing, modeling, editing and presentation clear.
- **Verifiable behavior.** Tests assert actual parsed and serialized output, including Unicode, nested formatting, escaping and round-trip equality — not merely that functions executed.

---

## Quick start

```sh
npm install
npm run build
npm test
npm start
```

Run the CLI directly from the compiled entry point:

```sh
node bin/docweave.js --help
node bin/docweave.js inspect examples/sample.html
node bin/docweave.js convert examples/sample.html examples/output.html
node bin/docweave.js validate examples/sample.html
```

`npm run dev -- --help` runs the same CLI from TypeScript sources without a build step.

---

## Command line

```
docweave inspect <file.html>                 Report document metadata and structure
docweave convert <input.html> <output.html>  Convert documents and print a summary
docweave validate <file.html>                Validate a document and report issues
docweave --version                           Print the version
docweave --help                              Print usage information
```

`inspect` prints section and block summaries with text previews. `convert` infers formats from file extensions, writes the output and reports block counts, warning counts and byte size. `validate` reports typed issues with JSON-style paths and exits non-zero when errors are present. All commands report missing files, invalid arguments and unknown commands with actionable messages.

---

## Library API

The public entry point is `dist/index.js` after `npm run build`:

```ts
import { parseHtml, serializeHtml, convert, validateDocument } from './dist/index.js';

const { document, warnings } = parseHtml('<h1>Hello</h1><p>World</p>');
const issues = validateDocument(document);
const { html } = serializeHtml(document);
const result = convert('<h1>Hello</h1>', 'html', 'html');

console.log(document.sections[0]?.blocks.length, warnings.length, issues.length, result.summary.bytes);
```

All functions are synchronous and return plain data, making them straightforward to compose or persist as JSON.

---

## Capabilities

| Area | Available today |
| --- | --- |
| Canonical model | Typed documents, sections, headings, paragraphs, text runs, styles, alignment, lists, tables, images, hyperlinks, page settings, metadata |
| HTML import | Headings, paragraphs, text, entities and Unicode, `strong`/`b`, `em`/`i`, `u`, line breaks, document title and language |
| HTML export | Complete HTML document skeleton, headings, paragraphs, escaped text and attributes, basic inline emphasis, line-break handling |
| Diagnostics | De-duplicated warnings with codes and source locations for unsupported markup and parse errors; typed validation issues with paths |
| Conversion | HTML→HTML conversion with a summary; explicit errors for formats outside the registry |
| CLI | `inspect`, `convert`, `validate`, `--help`, `--version`, meaningful exit codes |
| Tests | Parsing, serialization, nested formatting, Unicode, escaping, round-trip equality, validation, conversion and CLI subprocess coverage |

Additional model shapes are defined and validated even while their format adapters are still being developed; see the roadmap.

---

## Roadmap

Open work items are tracked here and described in detail in [ARCHITECTURE.md](ARCHITECTURE.md#11-roadmap):

- Complete the HTML adapter: lists, tables, images, hyperlinks, alignment and inline CSS styling.
- Introduce the immutable editing layer: insert/remove blocks, replace text, apply formatting, insert tables, update metadata.
- Extend validation and metadata/page-setting round-tripping across the full model.
- Add format adapters for additional document formats through the conversion registry.
- Expand the CLI with additional inspection views, format flags and richer summaries.
- Grow the test matrix alongside each adapter, including malformed-input and round-trip suites.

---

## Quality gates

```sh
npm run typecheck   # strict TypeScript check
npm run build       # compile to dist/
npm test            # build, then run the full node:test suite
npm start           # launch the CLI
```

Each change should pass all four commands, and CLI output should be inspected for real content rather than assumed correct.

---

## Project layout

```
bin/          executable CLI shim
src/
  model/      canonical document representation and factories
  validation/ schema validation and typed issues
  html/       HTML import, export and shared diagnostics
  convert/    format registry, orchestration and summaries
  cli/        command-line interface
  index.ts    public library entry point
tests/        behavioral test suites
examples/     sample input and generated output documents
```

---

## Credits

Created and maintained by **DOCWEAVE contributors**.

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 DOCWEAVE contributors.
