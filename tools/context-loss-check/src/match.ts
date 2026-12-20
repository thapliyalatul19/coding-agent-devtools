// Keyword-overlap matching between a fact and the compaction summary.
// Deliberately simple and explainable: lowercase, strip punctuation, drop stopwords,
// keep words of 3+ characters, compare light stems.

export type Status = 'kept' | 'partly kept' | 'not mentioned' | 'possible contradiction' | 'resolved/superseded' | 'uncertain';

const STOPWORDS = new Set(
  (
    'the and for are but not you your yours with this that these those from into onto then than them they their ' +
    'there here what when where which who whom why how was were been being have has had having does did doing done ' +
    'can could would should will shall may might must also just very really some any all each every both either ' +
    'neither our ours out over under about above below again further once only own same too more most other such ' +
    'its it\'s let lets let\'s use using used make sure please thanks thank okay yes yeah yep sure fine good great ' +
    'now still even ever never always don dont doesn didn isn aren wasn weren won wouldn shouldn couldn can\'t ' +
    'one two get got going want wants need needs like thing things something anything everything way also instead ' +
    'avoid prefer remember try into via per etc after before while because since until upon within without ' +
    'him her his hers she he it its we us me my mine i\'m i\'ll we\'ll we\'re you\'re you\'ll that\'s there\'s'
  ).split(/\s+/),
);

/** Lowercase, strip punctuation, drop stopwords, keep words of 3+ chars. */
export function contentWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    // numbers are kept at any length ("5 attempts", "30s"), other words need 3+ chars
    .filter((w) => w && (/\d/.test(w) || w.length >= 3) && !STOPWORDS.has(w));
  // one entry per stem, so "test" and "tests" count once
  const byStem = new Map<string, string>();
  for (const w of words) if (!byStem.has(stem(w))) byStem.set(stem(w), w);
  return [...byStem.values()];
}

/** Very light English stemming so "retries" matches "retry" and "handled" matches "handle". */
export function stem(w: string): string {
  if (/^\d+$/.test(w)) return w;
  const rules: Array<[RegExp, string]> = [
    [/ies$/, 'y'],
    [/ing$/, ''],
    [/ed$/, ''],
    [/es$/, ''],
    [/s$/, ''],
  ];
  for (const [re, rep] of rules) {
    if (re.test(w)) {
      const s = w.replace(re, rep);
      if (s.length >= 3) return s;
    }
  }
  return w;
}

export interface SummaryIndex {
  lower: string;
  stems: Set<string>;
  words: number;
}

export function indexSummary(summary: string): SummaryIndex {
  const lower = summary.toLowerCase();
  const raw = lower.replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
  const stems = new Set<string>();
  for (const w of raw) {
    stems.add(w);
    stems.add(stem(w));
  }
  const words = summary.split(/\s+/).filter(Boolean).length;
  return { lower, stems, words };
}

export interface Overlap {
  ratio: number;
  total: number;
  found: string[];
  missing: string[];
}

export function overlap(text: string, idx: SummaryIndex): Overlap {
  const words = contentWords(text);
  const found: string[] = [];
  const missing: string[] = [];
  for (const w of words) {
    if (idx.stems.has(w) || idx.stems.has(stem(w))) found.push(w);
    else missing.push(w);
  }
  return { ratio: words.length ? found.length / words.length : 0, total: words.length, found, missing };
}

/**
 * kept >= 60%, partly 30-60%, else not mentioned. Texts with fewer than `min` content words are not judged (null).
 * Short texts (3 content words or fewer) count as kept only when every word is found, because one shared
 * common word ("test") would otherwise decide the result.
 */
export function keywordStatus(text: string, idx: SummaryIndex, min = 2): { status: Status; ratio: number } | null {
  const o = overlap(text, idx);
  if (o.total < min) return null;
  const keptAt = o.total <= 3 ? 1 : 0.6;
  const status: Status = o.ratio >= keptAt ? 'kept' : o.ratio >= 0.3 ? 'partly kept' : 'not mentioned';
  return { status, ratio: o.ratio };
}
