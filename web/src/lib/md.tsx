import { Fragment, type ReactNode } from "react";

/** A small markdown renderer for our own docs: headings, paragraphs, lists, tables, code, links, bold. */
function inline(s: string): ReactNode[] {
  const out: ReactNode[] = []; const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g; let last = 0; let m: RegExpExecArray | null; let k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={k++} className="mono text-[13px] bg-lilac-100 rounded px-1">{t.slice(1, -1)}</code>);
    else { const mm = t.match(/\[([^\]]+)\]\(([^)]+)\)/)!; out.push(<a key={k++} className="underline text-iris" href={mm[2]} target="_blank" rel="noreferrer">{mm[1]}</a>); }
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const lines = text.split("\n"); const blocks: ReactNode[] = []; let i = 0; let k = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if (l.startsWith("```")) { const buf: string[] = []; i++; while (i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i++]); i++; blocks.push(<pre key={k++} tabIndex={0} className="mono text-[12px] bg-white/70 border border-lilac-200 rounded-xl p-4 overflow-x-auto my-4">{buf.join("\n")}</pre>); continue; }
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) { const n = h[1].length; blocks.push(n === 1 ? <h2 key={k++} className="text-3xl mt-8 mb-2">{inline(h[2])}</h2> : n === 2 ? <h3 key={k++} className="text-2xl mt-8 mb-2">{inline(h[2])}</h3> : <h4 key={k++} className="display text-xl mt-6 mb-1">{inline(h[2])}</h4>); i++; continue; }
    if (l.startsWith("|")) { const rows: string[][] = []; while (i < lines.length && lines[i].startsWith("|")) { if (!/^\|[\s:|-]+\|?$/.test(lines[i])) rows.push(lines[i].split("|").slice(1, -1).map((c) => c.trim())); i++; } blocks.push(<div key={k++} className="overflow-x-auto my-4"><table className="t"><thead><tr>{rows[0].map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead><tbody>{rows.slice(1).map((r, a) => <tr key={a}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody></table></div>); continue; }
    if (/^[-*]\s/.test(l)) { const items: string[] = []; while (i < lines.length && /^[-*]\s/.test(lines[i])) items.push(lines[i++].replace(/^[-*]\s/, "")); blocks.push(<ul key={k++} className="list-disc pl-6 my-3 grid gap-1">{items.map((t, j) => <li key={j}>{inline(t)}</li>)}</ul>); continue; }
    if (/^\d+\.\s/.test(l)) { const items: string[] = []; while (i < lines.length && /^\d+\.\s/.test(lines[i])) items.push(lines[i++].replace(/^\d+\.\s/, "")); blocks.push(<ol key={k++} className="list-decimal pl-6 my-3 grid gap-1">{items.map((t, j) => <li key={j}>{inline(t)}</li>)}</ol>); continue; }
    const buf: string[] = []; while (i < lines.length && lines[i].trim() && !/^(#|\||```|[-*]\s|\d+\.\s)/.test(lines[i])) buf.push(lines[i++]);
    blocks.push(<p key={k++} className="my-3 text-[16px] leading-relaxed">{inline(buf.join(" "))}</p>);
  }
  return <Fragment>{blocks}</Fragment>;
}
