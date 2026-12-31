import { agentJson, useAgentStore, type AppPage } from "./agentStore";
import type { VoiceSettings } from "../../../vite.agent";
import { ask } from "./ask";

/** The idea on screen, found again after the page reloads. */
export const OPEN_IDEA = "studio-open-idea";

/** The film Studio has open, as its address names it. */
export const openFilmName = () =>
  decodeURIComponent(/#project\/([^/?&]+)/.exec(window.location.hash)?.[1] ?? "") || undefined;

export async function openFilm(name: string, page: AppPage = "studio"): Promise<void> {
  const { setPage } = useAgentStore.getState();
  if (name === openFilmName()) return setPage(page);
  await agentJson(`films/${encodeURIComponent(name)}`, { method: "POST" });
  window.location.hash = `#project/${encodeURIComponent(name)}`;
  if (page !== "ideas") sessionStorage.removeItem(OPEN_IDEA);
  setPage(page);
  // A fresh page, so no undo step, selection or chat of the last film leaks into this one.
  window.dispatchEvent(new Event("studio-open-film"));
  window.location.reload();
}

/** Asks for a name; nothing happens when the person cancels. */
export async function newFilm(ideaId?: string): Promise<void> {
  const choices = [
    { id: "no", label: "Thôi" },
    { id: "new", label: "Tạo phim", needsText: true },
  ];
  const given = await ask({
    title: "Đặt tên phim mới",
    input: "Tên phim",
    voice: useAgentStore.getState().voice,
    choices,
  });
  if (given?.choice === "new") await makeFilm(given.text, ideaId, given.voice);
}

export async function makeFilm(
  title: string,
  ideaId?: string,
  voice?: VoiceSettings,
): Promise<void> {
  const { name } = await agentJson<{ name: string }>("films", {
    method: "POST",
    body: JSON.stringify({ title }),
  });
  if (voice)
    await agentJson(`film-voice?${new URLSearchParams({ film: name })}`, {
      method: "POST",
      body: JSON.stringify(voice),
    });
  if (ideaId) await carry(ideaId, name);
  await openFilm(name);
}

/** The film's chat goes on where the idea's stopped, with the notes it wrote. */
const carry = (ideaId: string, film: string) =>
  agentJson<{ id: string }>(`carry/${ideaId}?${new URLSearchParams({ film })}`, { method: "POST" });

/**
 * Goes on with an idea in Studio: in the film it became, else in the film that is open, else in a new one.
 * Gives the id of the chat to show when that film is already open.
 */
export async function continueIdea(ideaId: string, film?: string): Promise<string | undefined> {
  const films = (await agentJson<{ name: string }[]>("films")).map(({ name }) => name);
  const open = openFilmName();
  if (film && film !== open && films.includes(film)) return void (await openFilm(film));
  // Studio starts on an empty page that is not one of the films.
  if (!open || !films.includes(open)) return void (await newFilm(ideaId));
  if (film !== open) {
    const given = await ask({
      title: "Làm ý tưởng này ở đâu?",
      text: `Đặt tên để tạo phim mới, hoặc đưa vào phim đang mở là "${open}".`,
      input: "Tên phim mới",
      voice: useAgentStore.getState().voice,
      choices: [
        { id: "here", label: "Vào phim đang mở" },
        { id: "new", label: "Tạo phim mới", needsText: true },
      ],
    });
    if (!given) return;
    if (given.choice === "new") return void (await makeFilm(given.text, ideaId, given.voice));
  }
  return (await carry(ideaId, open)).id;
}
