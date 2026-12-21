import { test } from 'vitest';
import assert from 'node:assert/strict';
import { computeStreakDays, reorderChaptersInGroup, shouldCreateVersionSnapshot } from './manuscript';
import type { Chapter, WritingDayLog } from '../types/qalam';

function makeChapter(id: string, partId: string | null, order: number, content = '<p>Текст главы</p>'): Chapter {
  return {
    id,
    partId,
    title: `Глава ${id}`,
    content,
    order,
    wordCount: 2,
    updatedAt: 1000,
    versions: [],
  };
}

test('reorderChaptersInGroup moves chapter within same part and across parts', () => {
  const chapters = [
    makeChapter('c1', 'p1', 0),
    makeChapter('c2', 'p1', 1),
    makeChapter('c3', 'p2', 0),
  ];

  const movedWithin = reorderChaptersInGroup(chapters, 'c2', 'c1', 'p1');
  const p1 = movedWithin.filter((c) => c.partId === 'p1').sort((a, b) => a.order - b.order);
  assert.deepEqual(
    p1.map((c) => c.id),
    ['c2', 'c1']
  );

  const movedAcross = reorderChaptersInGroup(chapters, 'c1', 'c3', 'p2');
  const p2 = movedAcross.filter((c) => c.partId === 'p2').sort((a, b) => a.order - b.order);
  assert.deepEqual(
    p2.map((c) => c.id),
    ['c1', 'c3']
  );
});

test('shouldCreateVersionSnapshot respects content changes and interval', () => {
  const now = Date.now();
  const ch: Chapter = {
    ...makeChapter('c1', null, 0),
    versions: [
      {
        id: 'v1',
        createdAt: now - 1000,
        title: 'Глава 1',
        content: '<p>Старый текст</p>',
        wordCount: 2,
      },
    ],
  };

  assert.equal(shouldCreateVersionSnapshot(ch, 'Глава 1', '<p>Старый текст</p>'), false);
  assert.equal(shouldCreateVersionSnapshot(ch, 'Глава 1', '<p>Немного изменили</p>'), false);
  const longEdit = '<p>' + 'новоеслово '.repeat(45) + '</p>';
  assert.equal(shouldCreateVersionSnapshot(ch, 'Глава 1', longEdit), true);
});

test('computeStreakDays counts consecutive active writing days', () => {
  const ref = new Date(2026, 11, 21); // Dec 21, 2026
  const logs: Record<string, WritingDayLog> = {
    '2026-12-21': { date: '2026-12-21', wordsWritten: 420, minutesSpent: 20 },
    '2026-12-20': { date: '2026-12-20', wordsWritten: 610, minutesSpent: 30 },
    '2026-12-19': { date: '2026-12-19', wordsWritten: 300, minutesSpent: 15 },
    '2026-12-17': { date: '2026-12-17', wordsWritten: 500, minutesSpent: 25 },
  };
  assert.equal(computeStreakDays(logs, ref), 3);
});
