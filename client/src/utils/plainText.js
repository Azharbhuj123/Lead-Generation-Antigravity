/**
 * Strip HTML from scraped job descriptions for safe display.
 */
function stripMarkdownArtifacts(raw) {
  return String(raw)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/!\[\]\(\)/g, '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0 && !/^!\[\]/.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function toPlainText(value) {
  if (value == null) return '';
  let raw = String(value).trim();
  if (!raw) return '';

  if (/!\[[^\]]*\]\(|^#{1,6}\s/m.test(raw)) {
    return stripMarkdownArtifacts(raw);
  }

  if (!/<[a-z][\s\S]*>/i.test(raw)) {
    return raw;
  }

  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(raw, 'text/html');
      doc.body.querySelectorAll('br').forEach((el) => {
        el.replaceWith('\n');
      });
      doc.body.querySelectorAll('p, div, li, h1, h2, h3, h4, h5, h6').forEach((el) => {
        el.append('\n');
      });
      const text = (doc.body.textContent || '')
        .replace(/\u00a0/g, ' ')
        .split('\n')
        .map((line) => line.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('\n');
      return text.replace(/\n{3,}/g, '\n\n').trim();
    } catch {
      /* fall through to regex */
    }
  }

  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function toPlainTextPreview(value, maxLen = 160) {
  const text = toPlainText(value);
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen).trim()}…`;
}
