import type { Book } from '../types/qalam';

export function stripHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|blockquote|hr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(input: string): number {
  const plain = stripHtml(input);
  if (!plain) return 0;
  // Match Cyrillic, Latin, digits, or hyphenated/apostrophe words; ignore standalone em-dashes/punctuation
  const matches = plain.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu);
  return matches ? matches.length : 0;
}

export function estimateReadingMinutes(words: number, wpm = 190): number {
  if (words <= 0) return 0;
  return Math.max(1, Math.ceil(words / wpm));
}

export function makeExcerpt(html: string, maxLength = 120): string {
  const plain = stripHtml(html);
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength).trimEnd()}…`;
}

export function formatRelativeDateRu(timestamp: number, now = Date.now()): string {
  const d = new Date(timestamp);
  const current = new Date(now);

  const startOfToday = new Date(current.getFullYear(), current.getMonth(), current.getDate()).getTime();
  const startOfDate = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfDate) / 86_400_000);

  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

  if (diffDays === 0) return `Сегодня, ${time}`;
  if (diffDays === 1) return `Вчера, ${time}`;
  if (diffDays > 1 && diffDays < 7) return `${diffDays} дн. назад`;

  return d.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    ...(d.getFullYear() !== current.getFullYear() ? { year: 'numeric' } : {}),
  });
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatWordsRu(count: number): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  let unit = 'слов';
  if (abs < 11 || abs > 19) {
    if (last === 1) unit = 'слово';
    else if (last >= 2 && last <= 4) unit = 'слова';
  }
  return `${count.toLocaleString('ru-RU')} ${unit}`;
}

export function exportBookToMarkdown(book: Book): string {
  const lines: string[] = [];
  lines.push(`# ${book.title}`);
  if (book.subtitle) lines.push(`_${book.subtitle}_`);
  if (book.author) lines.push(`Автор: ${book.author}`);
  lines.push('');

  const sortedParts = [...book.parts].sort((a, b) => a.order - b.order);
  const rootChapters = book.chapters
    .filter((c) => !c.partId)
    .sort((a, b) => a.order - b.order);

  for (const ch of rootChapters) {
    lines.push(`## ${ch.title || 'Без названия'}`);
    lines.push('');
    lines.push(htmlToSimpleMarkdown(ch.content));
    lines.push('');
  }

  for (const part of sortedParts) {
    lines.push(`## ${part.title}`);
    lines.push('');
    const partChapters = book.chapters
      .filter((c) => c.partId === part.id)
      .sort((a, b) => a.order - b.order);
    for (const ch of partChapters) {
      lines.push(`### ${ch.title || 'Без названия'}`);
      lines.push('');
      lines.push(htmlToSimpleMarkdown(ch.content));
      lines.push('');
    }
  }

  return lines.join('\n').trim() + '\n';
}

function htmlToSimpleMarkdown(html: string): string {
  if (!html) return '';
  return html
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '# $1\n\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '## $1\n\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '### $1\n\n')
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner: string) => {
      const clean = stripHtml(inner);
      return `> ${clean}\n\n`;
    })
    .replace(/<hr\s*\/?>/gi, '\n---\n\n')
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
    .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
