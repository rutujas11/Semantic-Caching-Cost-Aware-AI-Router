import { Fragment, type ReactNode } from "react";

// Minimal markdown for model output, rendered as React elements (no HTML injection).
function inline(text: string, keyBase: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyBase}-${i++}`;
    if (tok.startsWith("`")) {
      parts.push(
        <code key={key} className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[0.85em] text-primary/90">
          {tok.slice(1, -1)}
        </code>
      );
    } else if (tok.startsWith("**")) {
      parts.push(
        <strong key={key} className="font-semibold text-foreground">
          {tok.slice(2, -2)}
        </strong>
      );
    } else {
      parts.push(<em key={key}>{tok.slice(1, -1)}</em>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r/g, "").split("\n");
  let i = 0;
  let k = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (line.trim().startsWith("```")) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) code.push(lines[i++] ?? "");
      i++;
      blocks.push(
        <pre key={k++} className="scrollbar-thin overflow-x-auto rounded-lg border border-white/[0.06] bg-black/40 p-3 font-mono text-[12px] leading-relaxed text-foreground/90">
          {code.join("\n")}
        </pre>
      );
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push(
        <p key={k++} className="pt-1 font-semibold text-foreground">
          {inline(heading[2] ?? "", `h${k}`)}
        </p>
      );
      i++;
      continue;
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]/.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(/^\s*([-*•]|\d+[.)])\s+/, ""));
        i++;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={k++} className={ordered ? "list-decimal space-y-1 pl-5 marker:text-muted-foreground" : "list-disc space-y-1 pl-5 marker:text-primary/60"}>
          {items.map((it, j) => (
            <li key={j}>{inline(it, `l${k}-${j}`)}</li>
          ))}
        </List>
      );
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && (lines[i] ?? "").trim() && !/^\s*([-*•]|\d+[.)])\s+|^#{1,4}\s|^```/.test(lines[i] ?? "")) {
      para.push(lines[i++] ?? "");
    }
    blocks.push(<p key={k++}>{para.map((p, j) => <Fragment key={j}>{j > 0 && " "}{inline(p, `p${k}-${j}`)}</Fragment>)}</p>);
  }

  return <div className="space-y-2.5 text-[14px] leading-relaxed text-foreground/85">{blocks}</div>;
}
