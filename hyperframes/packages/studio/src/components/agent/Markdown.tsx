import { Fragment, memo, type ReactNode } from "react";
import { marked, type Token, type Tokens } from "marked";
import { isNote, NoteLink } from "./NoteLink";

/** marked keeps "&amp;" for HTML output; React writes text, so it has to be turned back. */
const plain = (text: string) =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");

const all = (tokens: Token[] = []): ReactNode =>
  tokens.map((token, index) => <Fragment key={index}>{one(token)}</Fragment>);

const CELL = "border-b border-border-strong px-3 py-2 text-left align-top";

/** The assistant's own notes, and web addresses, become links: an answer may carry text from any page it read. */
function link({ href, tokens }: Tokens.Link): ReactNode {
  if (isNote(href)) return <NoteLink file={href}>{all(tokens)}</NoteLink>;
  if (!/^https?:\/\//i.test(href)) return all(tokens);
  return (
    <a
      href={href}
      title={href}
      target="_blank"
      rel="noreferrer"
      className="break-words text-accent-ink underline underline-offset-2"
    >
      {all(tokens)}
    </a>
  );
}

function list({ ordered, start, items }: Tokens.List): ReactNode {
  const rows = items.map((item, index) => (
    <li key={index} className="pl-1">
      {all(item.tokens)}
    </li>
  ));
  return ordered ? (
    <ol start={Number(start) || 1} className="flex list-decimal flex-col gap-1.5 pl-6">
      {rows}
    </ol>
  ) : (
    <ul className="flex list-disc flex-col gap-1.5 pl-6">{rows}</ul>
  );
}

function table({ header, rows }: Tokens.Table): ReactNode {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {header.map((cell, index) => (
              <th key={index} className={`${CELL} font-semibold`}>
                {all(cell.tokens)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, line) => (
            <tr key={line}>
              {row.map((cell, index) => (
                <td key={index} className={CELL}>
                  {all(cell.tokens)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Built from React elements, never from HTML, so nothing in an answer can run in this page. */
function one(token: Token): ReactNode {
  switch (token.type) {
    case "space":
    case "checkbox":
      return null;
    case "heading":
      return <p className="pt-2 text-step-16 font-semibold">{all(token.tokens)}</p>;
    case "paragraph":
      return <p>{all(token.tokens)}</p>;
    case "strong":
      return <strong className="font-semibold">{all(token.tokens)}</strong>;
    case "em":
      return <em>{all(token.tokens)}</em>;
    case "del":
      return <del>{all(token.tokens)}</del>;
    case "br":
      return <br />;
    case "hr":
      return <hr className="border-border-strong" />;
    case "codespan": {
      const text = plain(token.text);
      const code = <code className="rounded-sm bg-hover px-1.5 py-0.5 font-mono">{text}</code>;
      return isNote(text) ? <NoteLink file={text}>{code}</NoteLink> : code;
    }
    case "code":
      return <pre className="overflow-x-auto rounded-md bg-hover p-3 font-mono">{token.text}</pre>;
    case "blockquote":
      return (
        <blockquote className="border-l-2 border-border-strong pl-3 text-text-2">
          {all(token.tokens)}
        </blockquote>
      );
    case "link":
      return link(token as Tokens.Link);
    case "list":
      return list(token as Tokens.List);
    case "table":
      return table(token as Tokens.Table);
    case "html":
      // The one tag answers use, for a new line inside a table cell.
      return /^<br\s*\/?>$/i.test(token.raw.trim()) ? <br /> : token.raw;
    default:
      // Plain text, and everything not listed above (raw HTML too) as the characters it is.
      return "tokens" in token && token.tokens
        ? all(token.tokens)
        : plain("text" in token ? String(token.text) : token.raw);
  }
}

/** An answer of the assistant, with its headings, lists, tables and links. */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-3 break-words" data-no-translate>
      {all(marked.lexer(text, { gfm: true, breaks: true }))}
    </div>
  );
});
