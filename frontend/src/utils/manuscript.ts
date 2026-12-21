import type { Book, Chapter, ChapterVersion, WritingDayLog } from '../types/qalam';
import { countWords, getTodayKey } from './text';

export function getBookWordCount(book: Book): number {
  return book.chapters.reduce((sum, ch) => sum + (ch.wordCount ?? countWords(ch.content)), 0);
}

export function getSortedChapters(book: Book): Chapter[] {
  const partOrderMap = new Map<string, number>();
  book.parts.forEach((p) => partOrderMap.set(p.id, p.order));

  return [...book.chapters].sort((a, b) => {
    const pa = a.partId ? (partOrderMap.get(a.partId) ?? 9999) : -1;
    const pb = b.partId ? (partOrderMap.get(b.partId) ?? 9999) : -1;
    if (pa !== pb) return pa - pb;
    return a.order - b.order;
  });
}

export function reorderChaptersInGroup(
  chapters: Chapter[],
  draggedId: string,
  targetId: string,
  targetPartId: string | null
): Chapter[] {
  const dragged = chapters.find((c) => c.id === draggedId);
  if (!dragged || draggedId === targetId) return chapters;

  const updatedDragged: Chapter = { ...dragged, partId: targetPartId };
  const withoutDragged = chapters.filter((c) => c.id !== draggedId);

  const group = withoutDragged
    .filter((c) => c.partId === targetPartId)
    .sort((a, b) => a.order - b.order);

  const targetIdx = group.findIndex((c) => c.id === targetId);
  if (targetIdx === -1) {
    group.push(updatedDragged);
  } else {
    group.splice(targetIdx, 0, updatedDragged);
  }

  const reindexedGroup = group.map((c, index) => ({ ...c, order: index }));
  const others = withoutDragged.filter((c) => c.partId !== targetPartId);

  return [...others, ...reindexedGroup];
}

export function shouldCreateVersionSnapshot(
  chapter: Chapter,
  newTitle: string,
  newContent: string,
  minIntervalMs = 5 * 60 * 1000
): boolean {
  const latest: ChapterVersion | undefined = chapter.versions[0];
  if (!latest) return newContent.trim().length > 0;
  if (latest.content === newContent && latest.title === newTitle) return false;
  const elapsed = Date.now() - latest.createdAt;
  const wordDiff = Math.abs(countWords(newContent) - latest.wordCount);
  return elapsed >= minIntervalMs || wordDiff >= 40;
}

export function computeStreakDays(
  logs: Record<string, WritingDayLog>,
  referenceDate = new Date()
): number {
  let streak = 0;
  const cursor = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());

  for (let i = 0; i < 365; i++) {
    const key = getTodayKey(cursor);
    const entry = logs[key];
    if (entry && entry.wordsWritten > 0) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      // Today hasn't logged words yet; check if yesterday kept streak alive
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}
