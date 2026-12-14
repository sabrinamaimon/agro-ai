import React from 'react';

/* The chat model answers in Markdown (**bold**, ### headings, lists, | tables |).
   Shown as plain text that is unreadable, so this turns the common parts into
   real formatting. It builds React elements only, never raw HTML. */

import { BULLET, NUMBERED, HEADING, BOLD_TITLE, RULE, TABLE_ROW, TABLE_DIVIDER } from '../services/chatFormat';

// **bold**, __bold__, *italic*, `code` inside a line
function inline(text, keyBase) {
  const parts = [];
  const re = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyBase}-${i++}`;
    if (tok.startsWith('**') || tok.startsWith('__')) parts.push(<strong key={key}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith('`')) parts.push(<span key={key} className="chat-code">{tok.slice(1, -1)}</span>);
    else parts.push(<em key={key}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

const cells = (row) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

export default function ChatText({ text }) {
  const lines = String(text || '').replace(/<br\s*\/?>/gi, '\n').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    if (TABLE_ROW.test(line)) {
      const rows = [];
      while (i < lines.length && TABLE_ROW.test(lines[i])) {
        if (!TABLE_DIVIDER.test(lines[i])) rows.push(cells(lines[i]));
        i++;
      }
      const [head, ...body] = rows;
      blocks.push(
        <div className="chat-table-wrap" key={`t${i}`}>
          <table className="chat-table">
            <thead><tr>{head.map((c, j) => <th key={j}>{inline(c, `th${i}${j}`)}</th>)}</tr></thead>
            <tbody>
              {body.map((r, k) => (
                <tr key={k}>{r.map((c, j) => <td key={j}>{inline(c, `td${i}${k}${j}`)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (BULLET.test(line) || NUMBERED.test(line)) {
      const ordered = !BULLET.test(line);
      const items = [];
      while (i < lines.length && (ordered ? NUMBERED.test(lines[i]) : BULLET.test(lines[i]))) {
        const m = ordered ? lines[i].match(NUMBERED) : lines[i].match(BULLET);
        items.push(ordered ? { num: m[1], text: m[2] } : { text: m[1] });
        i++;
      }
      // Numbered items keep the model's own numbers (১., ২. in Bangla answers)
      blocks.push(
        <ul className={`chat-list${ordered ? ' chat-list-numbered' : ''}`} key={`l${i}`}>
          {items.map((it, j) => (
            <li key={j}>
              {ordered && <span className="chat-num">{it.num}.</span>}
              {inline(it.text, `li${i}${j}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (HEADING.test(line) || BOLD_TITLE.test(line)) {
      const title = (line.match(HEADING) || line.match(BOLD_TITLE))[1];
      blocks.push(<p className="chat-heading" key={`h${i}`}>{inline(title, `h${i}`)}</p>);
      i++;
      continue;
    }

    if (RULE.test(line)) { i++; continue; }

    // Paragraph: consecutive ordinary lines
    const para = [];
    while (
      i < lines.length && lines[i].trim() &&
      !TABLE_ROW.test(lines[i]) && !BULLET.test(lines[i]) && !NUMBERED.test(lines[i]) &&
      !HEADING.test(lines[i]) && !BOLD_TITLE.test(lines[i]) && !RULE.test(lines[i])
    ) {
      para.push(lines[i]);
      i++;
    }
    blocks.push(
      <p className="chat-para" key={`p${i}`}>
        {para.map((l, j) => (
          <React.Fragment key={j}>{j > 0 && <br />}{inline(l, `p${i}${j}`)}</React.Fragment>
        ))}
      </p>
    );
  }
  return <div className="message-text chat-rich">{blocks}</div>;
}
