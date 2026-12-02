const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4,
  five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
  forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90, hundred: 100,
  couple: 2, dozen: 12,
};

const KNOWN_ACRONYMS = new Set(['SQFT', 'LF', 'SF', 'FT', 'IN', 'SQ', 'SQYD', 'SY']);

const UNIT_PATTERN_STR =
  '(?:square\\s*feet|square\\s*foot|sq\\.?\\s*feet|sq\\.?\\s*foot|sq\\.?\\s*ft\\.?|sqft|s\\s*f|sf|' +
  'linear\\s*feet|linear\\s*foot|lin\\.?\\s*feet|lin\\.?\\s*foot|lin\\.?\\s*ft\\.?|linft|l\\s*f|lf|el\\s*eff|' +
  'feet|foot|ft\\.?|' +
  'square\\s*yards?|sq\\.?\\s*yds?\\.?|sqyd|s\\s*y|sy|' +
  'roofing\\s*squares?|squares?|sq\\.?|' +
  'inches|inch|in\\.?)';

const COMMON_PLURALS: Record<string, string> = {
  downspouts: 'downspout',
  screens: 'screen',
  'window screens': 'window screen',
  'window beads': 'window bead',
  shutters: 'shutter',
  vents: 'vent',
  pipes: 'pipe',
  fascias: 'fascia',
  lights: 'light',
  fixtures: 'fixture',
  windows: 'window',
  doors: 'door',
  gutters: 'gutter',
  shingles: 'shingle',
  tiles: 'tile',
  panels: 'panel',
  wraps: 'wrap',
  'window wraps': 'window wrap',
  aprons: 'apron',
  'gutter aprons': 'gutter apron',
  guards: 'guard',
  'gutter guards': 'gutter guard',
  flashings: 'flashing',
  cracks: 'crack',
  dents: 'dent',
  'gutter dents': 'gutter dent',
  punctures: 'puncture',
  scratches: 'scratch',
  tears: 'tear',
  holes: 'hole',
  fences: 'fence',
  ridges: 'ridge',
  valleys: 'valley',
  caps: 'cap',
  'ridge caps': 'ridge cap',
  soffits: 'soffit',
  posts: 'post',
  chimneys: 'chimney',
  louvers: 'louver',
};

const NUMBER_WORDS_ALT = Object.keys(NUMBER_WORDS).join('|');
const NUMBER_REGEX_STR =
  `(?:\\d+(?:\\.\\d+)?|\\d+\\s*(?:1\\/2|1\\/4|3\\/4)|(?:${NUMBER_WORDS_ALT})(?:[\\s\\-]+(?:${NUMBER_WORDS_ALT}))*(?:\\s+and\\s+a\\s+half)?)`;

function trimEndChars(str: string, chars: string): string {
  let end = str.length;
  while (end > 0 && chars.includes(str[end - 1])) {
    end--;
  }
  return str.slice(0, end);
}

/**
 * Parses a spoken or typed utterance into formatted damage items.
 * Handles single items, comma-separated lists, and multi-item phrases
 * (e.g., "3 downspouts and 2 window screens").
 */
export function parseDamageSpeech(spokenText: string): string[] {
  const trimmed = spokenText.trim();
  if (!trimmed) return [];

  const rawItems = splitMultiItemUtterance(trimmed);
  return rawItems
    .map((item) => formatSingleLine(item))
    .filter((item) => item.trim().length > 0);
}

/**
 * Formats a single or multi-line manual entry while preserving line breaks.
 */
export function formatDamageUtterance(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  return trimmed
    .split(/\r?\n/)
    .map((line) => formatSingleLine(line))
    .filter((line) => line.trim().length > 0)
    .join('\n');
}

export function splitMultiItemUtterance(input: string): string[] {
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const result: string[] = [];

  const commaBeforeMultRe = new RegExp(
    `,\\s*(?=(?:times?|qty|quantity|count|[x*×])\\s*(${NUMBER_REGEX_STR})\\b)`,
    'gi'
  );
  const commaBeforeTrailingNumRe = new RegExp(`,\\s*(?=(${NUMBER_REGEX_STR})\\s*$)`, 'gi');
  const commaBeforeTrailingUnitRe = new RegExp(
    `,\\s*(?=(${NUMBER_REGEX_STR})\\s*(${UNIT_PATTERN_STR})\\s*$)`,
    'gi'
  );
  const andSplitRe = /\s+(?:and|plus|then)\s+/i;

  for (const rawLine of lines) {
    let line = rawLine.replace(commaBeforeMultRe, ' ');
    line = line.replace(commaBeforeTrailingNumRe, ' ');
    line = line.replace(commaBeforeTrailingUnitRe, ' ');

    if (line.includes(',') || line.includes(';')) {
      const segments = line.split(/[,;]+(?:\s+and\s+|\s+)?/i);
      for (const seg of segments) {
        const s = seg.trim().replace(/^(?:and|plus|also)\s+/i, '').trim();
        if (s.length > 0) result.push(s);
      }
    } else if (andSplitRe.test(line)) {
      const parts = line
        .split(andSplitRe)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
      if (parts.length >= 2 && parts.some((p) => hasQuantityOrUnit(p))) {
        result.push(...parts);
      } else {
        result.push(line);
      }
    } else {
      result.push(line);
    }
  }

  return result.length > 0 ? result : [input];
}

function hasQuantityOrUnit(segment: string): boolean {
  const s = segment.trim();
  if (!s) return false;
  if (new RegExp(`^(${NUMBER_REGEX_STR})\\b.*`, 'i').test(s)) return true;
  if (new RegExp(`.*?\\b(${NUMBER_REGEX_STR})$`, 'i').test(s)) return true;
  if (new RegExp(`\\b${UNIT_PATTERN_STR}\\b`, 'i').test(s)) return true;
  if (/\b(?:times?|[x*×]\d+|\d+[x*×])\b/i.test(s)) return true;
  return false;
}

function formatSingleLine(line: string): string {
  let text = line.trim().replace(/^[-*•\s]+/, '').trim();
  if (!text) return '';

  text = stripConversationalFillers(text);
  text = normalizeDimensions(text);
  return extractAndApplyQuantity(text);
}

function stripConversationalFillers(raw: string): string {
  return raw
    .replace(
      /^(?:(?:please\s+)?(?:add|we\s+have|i\s+have|there\s+(?:is|are)|i\s+see|got|approx\.?|approximately|about)\s+)+/i,
      ''
    )
    .trim();
}

export function normalizeDimensions(text: string): string {
  const pass0 = text.replace(
    /\b(\d+)\s*(?:inches|inch|in\.?)\s*(?:by|\*|\s+x\s+)\s*(\d+)(?:\s*(?:inches|inch|in\.?))?\b/gi,
    '$1 by $2'
  );
  const pass1 = pass0.replace(/\b(\d+)\s*(?:by|\*|\s+x\s+)\s*(\d+)\b/gi, '$1x$2');
  return pass1.replace(/\b(\d+x\d+)\s*(?:by|\*|\s+x\s+)\s*(\d+)\b/gi, '$1x$2');
}

function extractAndApplyQuantity(rawText: string): string {
  const clean = rawText.trim();

  // Pattern 1: Suffix quantity with indicator e.g. "36x72 window bead times 3", "downspout *3"
  const suffixRe = new RegExp(
    `^(.*?)(?:[\\s,;\\-]+|(?<=[a-zA-Z0-9]))(?:times?|qty|quantity|count|[x*×])\\s*(${NUMBER_REGEX_STR})$`,
    'i'
  );
  const suffixMatch = clean.match(suffixRe);
  if (suffixMatch) {
    const item = trimEndChars(suffixMatch[1].trim(), ',.;-*xX ');
    const count = parseNumber(suffixMatch[2].trim());
    if (item.length > 0 && count !== null && count > 0) {
      return `${formatUnitOrBase(item)} x${count}`;
    }
  }

  // Pattern 2: Leading quantity indicator e.g. "times 3 downspouts", "3x downspouts", "*3 downspouts"
  const leadingTimeRe = new RegExp(
    `^(?:(?:times?|qty|quantity|count|[x*×])\\s*(${NUMBER_REGEX_STR})|(${NUMBER_REGEX_STR})\\s*[x*×])\\s+(.+)$`,
    'i'
  );
  const leadingTimeMatch = clean.match(leadingTimeRe);
  if (leadingTimeMatch) {
    const countStr = (leadingTimeMatch[1] || leadingTimeMatch[2] || '').trim();
    const rest = leadingTimeMatch[3].trim();
    const count = parseNumber(countStr);
    if (count !== null && count > 0 && rest.length > 0) {
      return `${formatUnitOrBase(rest)} x${count}`;
    }
  }

  // Pattern 3: Unit patterns e.g. "50 square feet vinyl siding", "drip edge 20 linear feet"
  const unitResult = tryFormatUnitPattern(clean);
  if (unitResult !== null) return unitResult;

  // Pattern 4: Leading standard count e.g. "3 downspouts", "two 36x72 window screens"
  const leadingCountRe = new RegExp(`^(${NUMBER_REGEX_STR})\\s+(.+)$`, 'i');
  const leadingCountMatch = clean.match(leadingCountRe);
  if (leadingCountMatch) {
    const countStr = leadingCountMatch[1].trim();
    const rest = leadingCountMatch[2].trim();
    if (!countStr.toLowerCase().includes('x')) {
      const count = parseNumber(countStr);
      if (count !== null && count >= 1 && count <= 99 && rest.length > 0) {
        return `${toTitleCase(normalizePlural(rest))} x${count}`;
      }
    }
  }

  // Pattern 5: Suffix count without indicator e.g. "downspout 3", "screens four"
  const suffixCountRe = new RegExp(`^(.*?)(?:[\\s,;\\-]+)(${NUMBER_REGEX_STR})$`, 'i');
  const suffixCountMatch = clean.match(suffixCountRe);
  if (suffixCountMatch) {
    const item = trimEndChars(suffixCountMatch[1].trim(), ',.;- ');
    const countStr = suffixCountMatch[2].trim();
    if (item.length > 0 && !/^\d+x\d+/.test(item)) {
      const count = parseNumber(countStr);
      if (count !== null && count >= 1 && count <= 99) {
        const formattedItem = formatUnitOrBase(item);
        return `${toTitleCase(normalizePlural(formattedItem))} x${count}`;
      }
    }
  }

  // Pattern 6: Embedded quantity e.g. "36x72 window screen time 2 scratched"
  const embeddedRe = new RegExp(
    `^(.*?)\\s+(?:times?|[x*×])\\s*(${NUMBER_REGEX_STR})\\s+(.+)$`,
    'i'
  );
  const embeddedMatch = clean.match(embeddedRe);
  if (embeddedMatch) {
    const prefix = trimEndChars(embeddedMatch[1].trim(), ',.;- ');
    const count = parseNumber(embeddedMatch[2].trim());
    const suffix = embeddedMatch[3].trim();
    if (count !== null && count > 0) {
      const combined = `${prefix} ${suffix}`.trim();
      return `${toTitleCase(normalizePlural(combined))} x${count}`;
    }
  }

  return toTitleCase(clean);
}

function formatUnitOrBase(item: string): string {
  return tryFormatUnitPattern(item) ?? toTitleCase(normalizePlural(item));
}

function tryFormatUnitPattern(text: string): string | null {
  const leadingUnitRe = new RegExp(
    `^(${NUMBER_REGEX_STR})\\s*(${UNIT_PATTERN_STR})(?:[,\\-:\\s]+(.*))?$`,
    'i'
  );
  const leadingMatch = text.match(leadingUnitRe);
  if (leadingMatch) {
    const parsedCount = parseQuantityString(leadingMatch[1].trim());
    const unit = resolveUnit(leadingMatch[2].trim());
    const rawRest = (leadingMatch[3] || '').trim();
    if (parsedCount !== null && unit !== null) {
      const rest = rawRest.replace(/^(?:of|in)\s+/i, '').trim();
      return rest.length > 0
        ? `${parsedCount} ${unit} ${toTitleCase(normalizePlural(rest))}`
        : `${parsedCount} ${unit}`;
    }
  }

  const trailingUnitRe = new RegExp(
    `^(.+?)(?:[\\s,;\\-]+)(${NUMBER_REGEX_STR})\\s*(${UNIT_PATTERN_STR})$`,
    'i'
  );
  const trailingMatch = text.match(trailingUnitRe);
  if (trailingMatch) {
    const rest = trimEndChars(trailingMatch[1].trim(), ',.;- ');
    const parsedCount = parseQuantityString(trailingMatch[2].trim());
    const unit = resolveUnit(trailingMatch[3].trim());
    if (parsedCount !== null && unit !== null && rest.length > 0) {
      const cleanedRest = rest.replace(/^(?:of|in)\s+/i, '').trim();
      return `${parsedCount} ${unit} ${toTitleCase(normalizePlural(cleanedRest))}`;
    }
  }

  return null;
}

function resolveUnit(unitStr: string): string | null {
  const lower = unitStr.toLowerCase().trim();
  if (/^(?:square\s*feet|square\s*foot|sq\.?\s*feet|sq\.?\s*foot|sq\.?\s*ft\.?|sqft|s\s*f|sf)$/.test(lower)) return 'SQFT';
  if (/^(?:linear\s*feet|linear\s*foot|lin\.?\s*feet|lin\.?\s*foot|lin\.?\s*ft\.?|linft|l\s*f|lf|el\s*eff)$/.test(lower)) return 'LF';
  if (/^(?:feet|foot|ft\.?)$/.test(lower)) return 'FT';
  if (/^(?:square\s*yards?|sq\.?\s*yds?\.?|sqyd|s\s*y|sy)$/.test(lower)) return 'SQYD';
  if (/^(?:roofing\s*squares?|squares?|sq\.?)$/.test(lower)) return 'SQ';
  if (/^(?:inches|inch|in\.?)$/.test(lower)) return 'IN';
  return null;
}

function parseQuantityString(str: string): string | null {
  const clean = str.trim().toLowerCase();
  if (/^\d+$/.test(clean)) return String(parseInt(clean, 10));
  if (/^\d+\.\d+$/.test(clean)) {
    const num = parseFloat(clean);
    return num % 1 === 0 ? String(Math.trunc(num)) : String(num);
  }

  const halfMatch = clean.match(/^(?:(\d+)\s+and\s+a\s+half|(\d+)\s*1\/2)$/);
  if (halfMatch) {
    const base = parseInt(halfMatch[1] || halfMatch[2] || '0', 10);
    return `${base}.5`;
  }
  if (clean === 'half' || clean === '1/2' || clean === 'a half') return '0.5';

  const parsedInt = parseNumber(clean);
  return parsedInt !== null ? String(parsedInt) : null;
}

function parseNumber(str: string): number | null {
  const clean = str.trim().toLowerCase();
  if (/^\d+$/.test(clean)) return parseInt(clean, 10);

  const parts = clean.split(/[\s\-]+/).filter((p) => p.length > 0);
  if (parts.length === 0) return null;

  let current = 0;
  for (const part of parts) {
    const n = NUMBER_WORDS[part];
    if (n === undefined) return null;
    if (n === 100) {
      current = current === 0 ? 100 : current * 100;
    } else {
      current += n;
    }
  }
  return current > 0 ? current : null;
}

function normalizePlural(name: string): string {
  const lower = name.toLowerCase().trim();
  if (COMMON_PLURALS[lower]) return COMMON_PLURALS[lower];

  const dropOne = [
    'screens', 'beads', 'doors', 'windows', 'spouts', 'gutters',
    'tiles', 'panels', 'shingles', 'dents', 'cracks', 'punctures',
    'valleys', 'ridges', 'guards', 'aprons',
  ];
  for (const suffix of dropOne) {
    if (lower.endsWith(suffix)) return name.slice(0, -1);
  }

  const dropTwo = ['scratches', 'flashes', 'splashes', 'boxes'];
  for (const suffix of dropTwo) {
    if (lower.endsWith(suffix)) return name.slice(0, -2);
  }

  return name;
}

const LOWERCASE_WORDS = new Set(['and', 'or', 'of', 'on', 'in', 'to', 'for', 'with']);

export function toTitleCase(input: string): string {
  if (!input) return '';
  return input
    .split(/\r?\n/)
    .map((line) =>
      line
        .split(' ')
        .filter((w) => w.trim().length > 0)
        .map((word) => {
          const cleanWord = word.trim();
          const lower = cleanWord.toLowerCase();
          const upper = cleanWord.toUpperCase();

          if (/^\d+x\d+(?:x\d+)?$/.test(lower)) {
            return lower;
          }
          if (/^[x*×]\d+$/.test(lower)) {
            return 'x' + lower.slice(1);
          }
          if (KNOWN_ACRONYMS.has(upper)) {
            return upper;
          }
          if (LOWERCASE_WORDS.has(lower)) {
            return lower;
          }
          const sanitized = cleanWord.replace(/\*/g, '');
          if (!sanitized) return '';
          return sanitized[0].toUpperCase() + sanitized.slice(1);
        })
        .join(' ')
        .replace(/[ \t]+/g, ' ')
        .trim()
    )
    .join('\n');
}
