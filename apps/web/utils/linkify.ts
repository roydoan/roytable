export interface TextSegment {
  type: 'text' | 'url' | 'email';
  text: string;
  href?: string;
}

const TOKEN_RE =
  /(https?:\/\/[^\s<>'"`]+)|([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;

const TRAILING_PUNCT_RE = /[.,);:!?]+$/;

export function isSafeHref(href: string | undefined | null): boolean {
  if (!href) return false;
  const trimmed = href.trim().toLowerCase();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:')
  );
}

export function parseTextSegments(input: string | null | undefined): TextSegment[] {
  const str = input == null ? '' : String(input);
  if (!str) return [];

  const segments: TextSegment[] = [];
  let lastIdx = 0;

  TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(str)) !== null) {
    const start = match.index;
    const raw = match[0];

    if (start > lastIdx) {
      segments.push({ type: 'text', text: str.slice(lastIdx, start) });
    }

    if (match[1]) {
      // URL match — strip trailing sentence punctuation cleanly
      const punctMatch = raw.match(TRAILING_PUNCT_RE);
      const cleanUrl = punctMatch ? raw.slice(0, raw.length - punctMatch[0].length) : raw;
      const trailing = punctMatch ? punctMatch[0] : '';

      if (cleanUrl && isSafeHref(cleanUrl)) {
        segments.push({ type: 'url', text: cleanUrl, href: cleanUrl });
      } else if (cleanUrl) {
        segments.push({ type: 'text', text: cleanUrl });
      }

      if (trailing) {
        segments.push({ type: 'text', text: trailing });
      }
    } else if (match[2]) {
      const email = raw;
      const href = `mailto:${email}`;
      if (isSafeHref(href)) {
        segments.push({ type: 'email', text: email, href });
      } else {
        segments.push({ type: 'text', text: email });
      }
    }

    lastIdx = start + raw.length;
  }

  if (lastIdx < str.length) {
    segments.push({ type: 'text', text: str.slice(lastIdx) });
  }

  return segments;
}

export function extractLinks(
  input: string | null | undefined,
): Array<{ type: 'url' | 'email'; text: string; href: string }> {
  return parseTextSegments(input)
    .filter((s): s is TextSegment & { type: 'url' | 'email'; href: string } =>
      (s.type === 'url' || s.type === 'email') && Boolean(s.href),
    )
    .map((s) => ({ type: s.type, text: s.text, href: s.href }));
}

export function hasLinkableText(input: string | null | undefined): boolean {
  if (!input) return false;
  const s = String(input);
  if (!s.includes('http://') && !s.includes('https://') && !s.includes('@')) return false;
  return extractLinks(s).length > 0;
}

export function openSafeExternalLink(href: string | undefined | null): boolean {
  if (!isSafeHref(href) || !href) return false;
  if (typeof window === 'undefined') return false;
  window.open(href, '_blank', 'noopener,noreferrer');
  return true;
}
