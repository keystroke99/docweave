import { readFileSync, writeFileSync } from 'node:fs';
import {
  convert,
  detectFormat,
  UnsupportedFormatError,
} from '../convert/convert.js';
import { parseHtml } from '../html/parse.js';
import type { ParseWarning } from '../html/shared.js';
import { blockText, countStats } from '../model/factory.js';
import { hasErrors, validateDocument, type ValidationIssue } from '../validation/validate.js';

const VERSION = '0.1.0';

function help(): string {
  return [
    'DOCWEAVE - modular document processing and conversion',
    '',
    'Usage:',
    '  docweave inspect <file.html>               Show document summary and structure',
    '  docweave convert <input.html> <output.html> Convert documents',
    '  docweave validate <file.html>              Validate a document',
    '  docweave --version                         Show version',
    '  docweave --help                            Show this help',
    '',
    'Currently supported: HTML (headings, paragraphs, text, bold/italic/underline).',
    'Tables, lists, images, links, editing and other formats are TODO.',
  ].join('\n');
}

function printWarnings(warnings: readonly ParseWarning[]): void {
  if (warnings.length === 0) return;
  console.log(`Warnings (${warnings.length}):`);
  for (const warning of warnings) {
    const location = warning.line === undefined ? '' : ` (line ${warning.line})`;
    console.log(`  [${warning.code}] ${warning.message}${location}`);
  }
}

function printIssues(issues: readonly ValidationIssue[]): void {
  if (issues.length === 0) {
    console.log('Valid document: no issues found.');
    return;
  }
  for (const issue of issues) {
    console.log(`  ${issue.severity.toUpperCase()} [${issue.code}] ${issue.path}: ${issue.message}`);
  }
}

function readFile(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`cannot read "${path}": ${reason}`);
  }
}

function inspect(path: string): number {
  const parsed = parseHtml(readFile(path));
  const stats = countStats(parsed.document);
  console.log(`Document: ${parsed.document.metadata.title ?? '(untitled)'}`);
  console.log(`Sections: ${stats.sections}, blocks: ${stats.blocks}, headings: ${stats.headings}, paragraphs: ${stats.paragraphs}`);
  console.log('Structure:');
  parsed.document.sections.forEach((section, sectionIndex) => {
    console.log(`  section[${sectionIndex}]`);
    section.blocks.forEach((block, blockIndex) => {
      const preview = blockText(block).replace(/\s+/g, ' ').slice(0, 60);
      console.log(`    ${blockIndex}: ${block.type} "${preview}"`);
    });
  });
  printWarnings(parsed.warnings);
  return 0;
}

function validate(path: string): number {
  const parsed = parseHtml(readFile(path));
  const issues = validateDocument(parsed.document);
  printIssues(issues);
  printWarnings(parsed.warnings);
  return hasErrors(issues) ? 1 : 0;
}

function convertFiles(inputPath: string, outputPath: string): number {
  const from = detectFormat(inputPath);
  const to = detectFormat(outputPath);
  if (from === undefined || to === undefined) {
    throw new UnsupportedFormatError(
      'only .html and .htm files are supported (use .html for the output file)',
    );
  }
  const result = convert(readFile(inputPath), from, to);
  try {
    writeFileSync(outputPath, result.output, 'utf8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`cannot write "${outputPath}": ${reason}`);
  }
  const summary = result.summary;
  console.log(
    `Converted ${inputPath} -> ${outputPath}: ${summary.blocks} blocks ` +
    `(${summary.headings} headings, ${summary.paragraphs} paragraphs), ` +
    `${summary.warnings} warnings, ${summary.bytes} bytes`,
  );
  printWarnings(result.warnings);
  return 0;
}

/** Run a CLI invocation and return the desired process exit code. */
export function run(argv: readonly string[]): number {
  const command = argv[0];
  if (command === undefined || command === '--help' || command === '-h') {
    console.log(help());
    return 0;
  }
  if (command === '--version' || command === '-v') {
    console.log(VERSION);
    return 0;
  }

  switch (command) {
    case 'inspect':
      if (argv.length !== 2) {
        throw new Error('usage: docweave inspect <file.html>');
      }
      return inspect(argv[1] as string);
    case 'validate':
      if (argv.length !== 2) {
        throw new Error('usage: docweave validate <file.html>');
      }
      return validate(argv[1] as string);
    case 'convert':
      if (argv.length !== 3) {
        throw new Error('usage: docweave convert <input.html> <output.html>');
      }
      return convertFiles(argv[1] as string, argv[2] as string);
    default:
      throw new Error(`unknown command "${command}"\n${help()}`);
  }
}

try {
  process.exitCode = run(process.argv.slice(2));
} catch (error) {
  console.error(`docweave: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
