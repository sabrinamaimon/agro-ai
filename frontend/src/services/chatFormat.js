// Markdown patterns shared by the chat formatter (ChatText.jsx) and the plain-text copy
export const BULLET = /^\s*[*\-•]\s+(.*)$/;
export const NUMBERED = /^\s*([0-9০-৯]+)[.)]\s+(.*)$/;
export const HEADING = /^\s*#{1,6}\s+(.*)$/;
// A line that is only bold text, used by the model as a section title
export const BOLD_TITLE = /^\s*(?:\*\*|__)([^*_]+?)(?:\*\*|__)\s*[:：]?\s*$/;
export const RULE = /^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/;
export const TABLE_ROW = /^\s*\|.*\|\s*$/;
export const TABLE_DIVIDER = /^\s*\|?[\s:|-]+\|?\s*$/;

// The same answer without Markdown signs, for reading aloud and copying
export function plainText(text) {
  return String(text || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .split('\n')
    .filter((l) => !(l.includes('|') && l.includes('-') && TABLE_DIVIDER.test(l)))
    .filter((l) => !RULE.test(l))
    .map((l) => l
      .replace(HEADING, '$1')
      .replace(BOLD_TITLE, '$1')
      .replace(/^\s*[*-]\s+/, '• ')
      .replace(/^\s*\|(.*)\|\s*$/, (_, row) => row.split('|').map((c) => c.trim()).filter(Boolean).join(' — '))
      .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, '$1$2')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*([^*\s][^*]*)\*/g, '$1'))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
