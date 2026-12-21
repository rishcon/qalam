import { test } from 'vitest';
import assert from 'node:assert/strict';
import { countWords, estimateReadingMinutes, formatWordsRu, makeExcerpt, stripHtml } from './text';

test('stripHtml removes tags and decodes common entities', () => {
  const raw = '<p>Она открыла &laquo;Окно&raquo; &mdash; тишина.</p><p>Второй абзац.</p>';
  assert.equal(stripHtml(raw), 'Она открыла «Окно» — тишина. Второй абзац.');
});

test('countWords accurately counts Russian and Latin prose while ignoring dashes', () => {
  const html = '<p>Анна посмотрела на маяк — вдали шумело море.</p><p>Project Qalam 2026.</p>';
  assert.equal(countWords(html), 10);
  assert.equal(countWords(''), 0);
  assert.equal(countWords('<p> — ... </p>'), 0);
});

test('estimateReadingMinutes returns minimum 1 minute for non-empty text', () => {
  assert.equal(estimateReadingMinutes(0), 0);
  assert.equal(estimateReadingMinutes(40), 1);
  assert.equal(estimateReadingMinutes(380), 2);
});

test('makeExcerpt truncates cleanly with ellipsis', () => {
  assert.equal(makeExcerpt('<p>Короткий текст</p>', 50), 'Короткий текст');
  const long = '<p>' + 'слово '.repeat(30) + '</p>';
  const excerpt = makeExcerpt(long, 30);
  assert.ok(excerpt.endsWith('…'));
  assert.ok(excerpt.length <= 31);
});

test('formatWordsRu uses proper Russian plural declensions', () => {
  assert.equal(formatWordsRu(1), '1 слово');
  assert.equal(formatWordsRu(2), '2 слова');
  assert.equal(formatWordsRu(5), '5 слов');
  assert.equal(formatWordsRu(11), '11 слов');
  assert.equal(formatWordsRu(21), '21 слово');
});
