import type { CaptionItem } from '../types';

export interface YouTubeSeoPack {
  titles: string[];
  description: string;
  hashtags: string[];
  tags: string[];
  chapters: string[];
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'your', 'you', 'from', 'are',
  'was', 'were', 'have', 'has', 'had', 'not', 'but', 'all', 'can', 'will',
  'just', 'when', 'what', 'which', 'how', 'why', 'one', 'two', 'now', 'our',
  'into', 'about', 'more', 'right', 'here', 'there', 'they', 'them', 'very',
  'make', 'like', 'get', 'use', 'indha', 'unga', 'idha', 'avanga', 'pannum',
  'pannalam', 'panranga', 'varum', 'ellame', 'wait', 'stop', 'step',
]);

function formatChapterTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function titleCase(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Generates clickable YouTube titles, chaptered description, hashtags, and tags
 * 100% locally from active transcript captions — zero API calls.
 */
export function generateYouTubeSeoPack(
  captions: CaptionItem[],
  videoName: string,
): YouTubeSeoPack {
  const active = captions.filter((c) => !c.cut).sort((a, b) => a.start - b.start);
  const fullText = active.map((c) => c.text).join(' ');

  // Extract top keywords by frequency
  const freq = new Map<string, number>();
  const tokens = fullText
    .toLowerCase()
    .replace(/[^a-z0-9\u0B80-\u0BFF\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

  for (const w of tokens) {
    freq.set(w, (freq.get(w) ?? 0) + 1);
  }

  const topWords = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([w]) => w);

  const primary = titleCase(topWords[0] ?? 'YouTube');
  const secondary = titleCase(topWords[1] ?? 'Editing');
  const fallbackTopic = videoName
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  const topic = active[0]?.text.replace(/[.!?]+$/, '').slice(0, 52) || fallbackTopic || `${primary} Guide`;

  const titles = [
    `${topic} (Zero Cost!)`,
    `Stop Doing This! ${primary} & ${secondary} Secrets for Creators`,
    `How to Master ${primary} Fast — 100% Free Workflow`,
    `${primary} Hack Nobody Tells You (Tamil / Tanglish + English)`,
    `3 Quick ${primary} Tips to Grow Faster on YouTube`,
  ];

  // Build chapter markers spaced sensibly
  const chapters: string[] = [];
  if (active.length) {
    const stride = Math.max(1, Math.ceil(active.length / 6));
    chapters.push(`0:00 Intro — ${active[0].text.slice(0, 46)}`);
    for (let i = stride; i < active.length; i += stride) {
      chapters.push(`${formatChapterTime(active[i].start)} ${active[i].text.slice(0, 50)}`);
    }
  }

  const baseHashtags = [
    'shorts',
    'youtube',
    'videoediting',
    'creators',
    'freeaitools',
    'tamiltech',
  ];
  const keywordTags = topWords
    .filter((w) => /^[a-z0-9]+$/.test(w))
    .slice(0, 6);
  const uniqueTags = Array.from(new Set([...keywordTags, ...baseHashtags])).slice(0, 12);
  const hashtags = uniqueTags.map((t) => `#${t}`);

  const summaryLine =
    active
      .slice(0, 2)
      .map((c) => c.text)
      .join(' ')
      .slice(0, 200) || `Learn ${primary} faster with zero-cost browser tools.`;

  const description = [
    summaryLine,
    '',
    'Edited locally with Nexa AI Edit (Zero-API browser studio).',
    ...(chapters.length ? ['', 'Chapters:', ...chapters] : []),
    '',
    hashtags.slice(0, 8).join(' '),
  ].join('\n');

  return {
    titles,
    description,
    hashtags,
    tags: uniqueTags,
    chapters,
  };
}
