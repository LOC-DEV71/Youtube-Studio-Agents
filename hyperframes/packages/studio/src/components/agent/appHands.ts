/** The assistant's hands in the app: it sees what the person can press or fill in, and does it for them. */
export interface AppWish {
  act: "look" | "press" | "fill";
  /** A number from the last look, or the words on the thing. */
  target?: string;
  text?: string;
}

const THINGS =
  "button, a[href], input, textarea, select, summary, [role=button], [role=tab], [role=menuitem], [role=menuitemradio], [role=option], [role=switch], [role=checkbox], [role=radio], [role=slider], [contenteditable=true]";
/** Its own chat: pressing Stop or Send there would be talking to itself. */
const CHAT = "[data-agent-chat]";
/** What cannot be taken back stays with the person. */
const FOR_THE_PERSON = /^(xóa|xoá|gỡ|delete|remove|khóa app|đặt lại|reset)(\s|$)/i;
const MOST = 500;
/** Of many alike in a row, such as the marks on the timeline, only the first few are written out. */
const ALIKE = 6;

let seen: HTMLElement[] = [];

const tidy = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

function nameOf(element: HTMLElement): string {
  const labels = (element as HTMLInputElement).labels;
  return (
    tidy(element.getAttribute("aria-label")) ||
    tidy(element.innerText) ||
    tidy(labels?.[0]?.innerText) ||
    tidy(element.title) ||
    tidy(element.getAttribute("placeholder"))
  ).slice(0, 100);
}

const isSecret = (element: Element) =>
  element instanceof HTMLInputElement && (element.type === "password" || element.type === "file");

const isOff = (element: HTMLElement) => element.matches(":disabled, [aria-disabled=true]");

/** What lies behind an open page is there, but out of reach. */
const inReach = (element: HTMLElement) =>
  !element.closest(`${CHAT}, [data-window-bar], [inert], [aria-hidden=true]`) &&
  element.getClientRects().length > 0;

function stateOf(element: HTMLElement): string {
  if (isSecret(element)) return "only the person fills this in";
  if (element instanceof HTMLSelectElement) {
    const choices = [...element.options].map(({ text }) => text).join(" | ");
    return `"${element.selectedOptions[0]?.text ?? ""}" of: ${choices.slice(0, 600)}`;
  }
  if (element instanceof HTMLInputElement && /^(checkbox|radio)$/.test(element.type))
    return element.checked ? "on" : "off";
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)
    return `"${element.value.slice(0, 200)}"`;
  const on = ["aria-pressed", "aria-checked", "aria-selected", "aria-expanded"].find((name) =>
    element.hasAttribute(name),
  );
  // A picker is named by its label; what is written on it is the present choice.
  const shown = tidy(element.innerText).slice(0, 100);
  const choice = element.hasAttribute("aria-label") && shown !== nameOf(element) && shown;
  return [choice && `"${choice}"`, on && `${on.slice(5)}: ${element.getAttribute(on)}`]
    .filter(Boolean)
    .join(", ");
}

/** An open dialog covers the rest, so only what is in it can be used. */
const ground = () =>
  [...document.querySelectorAll<HTMLElement>("[role=dialog], [role=alertdialog], dialog[open]")]
    .filter(inReach)
    .at(-1) ?? document.body;

function look(): string {
  const place = ground();
  // Menus open beside the page, not inside the dialog they belong to.
  const menus = [...document.querySelectorAll<HTMLElement>("[role=menu], [role=listbox]")];
  const found = [place, ...menus].flatMap((one) => [...one.querySelectorAll<HTMLElement>(THINGS)]);
  seen = [...new Set(found)].filter((one) => inReach(one) && nameOf(one)).slice(0, MOST);
  const lines: string[] = [];
  let like = "";
  let alike = 0;
  for (const [at, one] of seen.entries()) {
    const name = nameOf(one);
    const kind = one.getAttribute("role") ?? one.tagName.toLowerCase();
    const start = `${kind} ${name.split(" ").slice(0, 2).join(" ")}`;
    alike = start === like ? alike + 1 : 1;
    like = start;
    if (alike > ALIKE) {
      if (alike === ALIKE + 1) lines.push("… more like these, found by their words");
      continue;
    }
    const state = [stateOf(one), isOff(one) && "cannot be used now"].filter(Boolean).join(", ");
    lines.push(`${at + 1}. ${kind} "${name}"${state && ` (${state})`}`);
  }
  const words = [...place.querySelectorAll<HTMLElement>("h1, h2, h3, p, [role=status]")]
    .filter(inReach)
    .map((one) => tidy(one.innerText));
  return `${place === document.body ? "" : "A dialog is open.\n"}Text: ${words.join(" / ").slice(0, 2500)}\n\n${lines.join("\n")}`;
}

function find(target = ""): HTMLElement {
  const byNumber = /^\d+$/.test(target) ? seen[Number(target) - 1] : undefined;
  // Words are looked for in what is there now: something may have loaded since the last look.
  if (!byNumber) look();
  const words = tidy(target).toLowerCase();
  const names = seen.map((one) => nameOf(one).toLowerCase());
  const same = seen.filter((_, at) => names[at] === words);
  const part = seen.filter((_, at) => words && names[at].includes(words));
  const found = byNumber ?? (same.length ? same : part);
  if (Array.isArray(found) && found.length > 1)
    throw new Error(`Several things are called "${target}": use the number from look.`);
  const one = Array.isArray(found) ? found[0] : found;
  if (!one?.isConnected) throw new Error(`"${target}" is not on the screen now: look again.`);
  if (isOff(one)) throw new Error(`"${nameOf(one)}" cannot be used now.`);
  return one;
}

function press(one: HTMLElement): void {
  if (FOR_THE_PERSON.test(nameOf(one)))
    throw new Error(`"${nameOf(one)}" cannot be undone: tell the person where to press it.`);
  one.scrollIntoView({ block: "nearest" });
  one.focus();
  const at = { bubbles: true, cancelable: true, button: 0 };
  // Menus open on the first of these, plain buttons on the click.
  one.dispatchEvent(
    new PointerEvent("pointerdown", { ...at, pointerType: "mouse", isPrimary: true }),
  );
  one.dispatchEvent(new MouseEvent("mousedown", at));
  one.dispatchEvent(
    new PointerEvent("pointerup", { ...at, pointerType: "mouse", isPrimary: true }),
  );
  one.dispatchEvent(new MouseEvent("mouseup", at));
  one.click();
}

function fill(one: HTMLElement, text: string): void {
  if (isSecret(one)) throw new Error("Passwords, keys and files are for the person to fill in.");
  one.focus();
  if (one instanceof HTMLSelectElement) {
    const wanted = tidy(text).toLowerCase();
    const choices = [...one.options];
    const choice =
      choices.find((option) => tidy(option.text).toLowerCase() === wanted) ??
      choices.find((option) => tidy(option.text).toLowerCase().includes(wanted));
    if (!choice) throw new Error(`There is no "${text}" in that list.`);
    one.value = choice.value;
  } else if (one instanceof HTMLInputElement || one instanceof HTMLTextAreaElement) {
    // Through the element's own setter, or React takes the new value for the old one.
    const kind = one instanceof HTMLInputElement ? HTMLInputElement : HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(kind.prototype, "value")?.set?.call(one, text);
    one.dispatchEvent(new Event("input", { bubbles: true }));
  } else throw new Error(`"${nameOf(one)}" is pressed, not filled in.`);
  one.dispatchEvent(new Event("change", { bubbles: true }));
  one.blur(); // Fields keep what was typed once they are left.
}

export async function moveHands({ act, target, text }: AppWish): Promise<string> {
  if (act === "press") press(find(target));
  if (act === "fill") fill(find(target), text ?? "");
  if (act !== "look") await new Promise((done) => setTimeout(done, 700));
  return look();
}
