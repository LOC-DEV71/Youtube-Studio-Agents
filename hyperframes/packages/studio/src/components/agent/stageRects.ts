import type { Place } from "./crew";

export type Rect = Pick<DOMRect, "left" | "top" | "width" | "height">;

export const rectOf = (element: Element | null | undefined): Rect | null => {
  if (!element) return null;
  // Plain numbers: a DOMRect spread into a style leaves nothing.
  const { left, top, width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0 ? { left, top, width, height } : null;
};

const tab = (names: RegExp) =>
  [...document.querySelectorAll(".hf-dock-tab-label")].find((label) =>
    names.test(label.textContent?.trim() ?? ""),
  );

/** The panel under a tab, from the tab down: where a pointer has room to move. */
function under(names: RegExp): Rect | null {
  const label = rectOf(tab(names));
  return label && { left: label.left, top: label.top, width: 220, height: 190 };
}

export const previewRect = () => rectOf(document.querySelector("hyperframes-player"));
export const assetsRect = () => rectOf(tab(/^(Assets|Tư liệu)$/));

export const clipOf = (key: string) =>
  document.querySelector<HTMLElement>(`[data-el-id="${CSS.escape(key)}"]`);

export function rectFor(place: Place): Rect | null {
  if (place === "assets") return under(/^(Assets|Tư liệu)$/) ?? previewRect();
  if (place === "code") return under(/^(Code|Mã)$/) ?? previewRect();
  if (place === "timeline") {
    const label = rectOf(tab(/^(Timeline|Dòng thời gian)$/));
    if (label) return { left: label.left + 60, top: label.top + 90, width: 520, height: 150 };
  }
  return previewRect();
}
