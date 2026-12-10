import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const bin = fileURLToPath(new URL('../bin/docweave.js', import.meta.url));
const sample = fileURLToPath(new URL('../examples/sample.html', import.meta.url));

function cli(args: readonly string[]): string {
  return execFileSync(process.execPath, [bin, ...args], { encoding: 'utf8' });
}

test('help and version work', () => {
  assert.match(cli(['--help']), /Usage:[\s\S]*docweave inspect/);
  assert.match(cli(['--version']), /0\.1\.0/);
});

test('inspect prints a real document summary', () => {
  const output = cli(['inspect', sample]);
  assert.match(output, /DOCWEAVE sample/);
  assert.match(output, /headings: 2/);
  assert.match(output, /unsupported-block/);
});

test('convert writes real output and prints a summary', () => {
  const directory = mkdtempSync(join(tmpdir(), 'docweave-'));
  try {
    const input = join(directory, 'in.html');
    const outputPath = join(directory, 'out.html');
    writeFileSync(input, '<h1>Hi</h1><p>caf&eacute;</p>', 'utf8');
    const output = cli(['convert', input, outputPath]);
    assert.match(output, /Converted .* -> .*: 2 blocks \(1 headings, 1 paragraphs\)/);
    const written = readFileSync(outputPath, 'utf8');
    assert.match(written, /<h1>Hi<\/h1>/);
    assert.match(written, /<p>café<\/p>/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('unknown commands fail with a clear error', () => {
  assert.throws(() => cli(['nope']), (error: unknown) => {
    assert.ok(error instanceof Error);
    return /unknown command "nope"/.test(String((error as { stderr?: Buffer }).stderr ?? ''));
  });
});
