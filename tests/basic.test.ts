import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert, UnsupportedFormatError } from '../src/convert/convert.js';
import { parseHtml } from '../src/html/parse.js';
import { serializeHtml } from '../src/html/serialize.js';
import { hasErrors, validateDocument } from '../src/validation/validate.js';

test('parses headings, paragraphs and nested formatting', () => {
  const { document, warnings } = parseHtml(
    '<h1>Title</h1><p>Hello <strong>bold <em>and italic</em></strong>.</p>',
  );
  assert.equal(warnings.filter((warning) => warning.code.startsWith('unsupported')).length, 0);
  assert.equal(document.metadata.title, undefined);
  const first = document.sections[0]?.blocks[0];
  assert.deepEqual(first, {
    type: 'heading',
    level: 1,
    children: [{ type: 'text', text: 'Title', style: {} }],
  });
  assert.deepEqual(document.sections[0]?.blocks[1], {
    type: 'paragraph',
    children: [
      { type: 'text', text: 'Hello ', style: {} },
      { type: 'text', text: 'bold ', style: { bold: true } },
      { type: 'text', text: 'and italic', style: { bold: true, italic: true } },
      { type: 'text', text: '.', style: {} },
    ],
  });
});

test('preserves Unicode, entities and escapes serialized output', () => {
  const html = '<p>caf&eacute; &amp; 日本語 &lt;tag&gt; — ok</p>';
  const { document } = parseHtml(html);
  const { html: output } = serializeHtml(document);
  assert.match(output, /<p>café &amp; 日本語 &lt;tag&gt; — ok<\/p>/);
  assert.doesNotMatch(output, /&eacute;/);
});

test('reports unsupported elements instead of dropping their text', () => {
  const { document, warnings } = parseHtml('<table><tr><td>cell text</td></tr></table>');
  assert.ok(warnings.some((warning) => warning.code === 'unsupported-block'));
  assert.match(document.sections[0]?.blocks[0]?.type === 'paragraph'
    ? JSON.stringify(document.sections[0]?.blocks[0])
    : '', /cell text/);
});

test('round-trips content through parse -> serialize -> parse', () => {
  const source = [
    '<!DOCTYPE html><html lang="en"><head><title>T</title></head><body>',
    '<h1>Café &amp; 日本語</h1>',
    '<p>Plain <strong>bold</strong> and <u>underlined</u> text.</p>',
    '</body></html>',
  ].join('');
  const first = parseHtml(source).document;
  const second = parseHtml(serializeHtml(first).html).document;
  assert.deepEqual(second, first);
});

test('parsed documents validate without false errors', () => {
  const { document } = parseHtml('<h1>Title</h1><p>Some text.</p>');
  const issues = validateDocument(document);
  assert.equal(hasErrors(issues), false, JSON.stringify(issues));
});

test('convert produces a summary and rejects other formats', () => {
  const result = convert('<h1>Hi</h1><p>Text</p>', 'html', 'html');
  assert.equal(result.summary.headings, 1);
  assert.equal(result.summary.paragraphs, 1);
  assert.match(result.output, /<h1>Hi<\/h1>/);
  assert.throws(() => convert('x', 'html', 'pdf'), UnsupportedFormatError);
});
