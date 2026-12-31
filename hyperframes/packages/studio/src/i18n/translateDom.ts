import { toVietnamese } from "./dictionary";

const ATTRIBUTES = ["title", "aria-label", "placeholder"];
// The person's own words and code: never translated.
const SKIP =
  "script,style,code,pre,textarea,[contenteditable='true'],.cm-editor,[data-no-translate]";

const written = new WeakMap<Node, string>();

function translateText(node: Text): void {
  const text = node.data;
  const parent = node.parentElement;
  if (written.get(node) === text || !parent || parent.closest(SKIP)) return;
  // An <option> without a value attribute submits its text, so its text has to stay as written.
  if (parent instanceof HTMLOptionElement && !parent.hasAttribute("value")) return;
  const next = toVietnamese(text);
  if (next === null || next === text) return;
  written.set(node, next);
  node.data = next;
}

function translateAttributes(element: Element): void {
  if (element.closest(".cm-editor,[data-no-translate]")) return;
  for (const name of ATTRIBUTES) {
    const value = element.getAttribute(name);
    const next = value && toVietnamese(value);
    if (next && next !== value) element.setAttribute(name, next);
  }
}

function translateTree(root: Node): void {
  if (root instanceof Text) return translateText(root);
  if (!(root instanceof Element)) return;
  translateAttributes(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Text) translateText(node);
    else if (node instanceof Element) translateAttributes(node);
  }
}

/** Shows Studio's own interface in Vietnamese. The composition is in an iframe, so it is never touched. */
export function translateStudio(root: HTMLElement): () => void {
  document.documentElement.lang = "vi";
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "childList") record.addedNodes.forEach(translateTree);
      else if (record.target instanceof Text) translateText(record.target);
      else if (record.target instanceof Element) translateAttributes(record.target);
    }
  });
  observer.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRIBUTES,
  });
  translateTree(root);
  return () => observer.disconnect();
}
