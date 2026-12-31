import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Markdown } from "./Markdown";

const html = (text: string) => renderToStaticMarkup(<Markdown text={text} />);

it("draws what an answer usually holds", () => {
  const out = html("## Kết luận\n\n- **Sự thật**: 125 & hơn\n\n| a | b |\n|---|---|\n| 1 | 2 |");
  expect(out).toContain("Kết luận</p>");
  expect(out).toContain('<strong class="font-semibold">Sự thật</strong>: 125 &amp; hơn');
  expect(out).toMatch(/<td[^>]*>2<\/td>/);
});

it("links web addresses only, and shows HTML as text", () => {
  expect(html("[x](https://nasa.gov)")).toContain('href="https://nasa.gov"');
  expect(html("[x](javascript:alert(1))")).not.toContain("href");
  expect(html("| a |\n|---|\n| 1<br>2 |")).toContain("1<br/>2");
  expect(html('<img src=x onerror="alert(1)">')).not.toContain("<img");
});
