import { create } from "zustand";
import { agentJson } from "./agentStore";
import { onWindowSays, tellWindow } from "./appWindow";
import { tell } from "./ask";
import { chatFilm } from "./chatFilm";
import type { ChatKind } from "./chatStore";
import { openFilmName } from "./filmActions";

interface Assistant {
  /** The app's window as it looked when the person wanted to circle something. */
  shot: string | null;
  /** The circled part, waiting in the message box. */
  picture: string | null;
  listening: boolean;
  /** What was understood so far. */
  words: string;
  level: number;
  /** Spoken to the end, on its way into the message box. */
  said: string | null;
  /** Shown for a moment when nothing was understood. */
  trouble: string | null;
  /** Answered while nobody was looking. */
  unread: boolean;
}

export const useAssistant = create<Assistant>(() => ({
  shot: null,
  picture: null,
  listening: false,
  words: "",
  level: 0,
  said: null,
  trouble: null,
  unread: false,
}));

function finish(text: string, trouble: string) {
  useAssistant.setState({ listening: false, words: "", level: 0, said: text || null });
  if (text) return;
  useAssistant.setState({ trouble });
  setTimeout(() => useAssistant.setState({ trouble: null }), 3000);
}

/** Pressed again it stops, and keeps what was understood until then. */
export function toggleListening(): void {
  const { listening, words } = useAssistant.getState();
  if (listening) {
    tellWindow("hush");
    if (words) finish(words, "");
    else useAssistant.setState({ listening: false, level: 0 });
    return;
  }
  useAssistant.setState({ listening: true, words: "", level: 0, trouble: null });
  tellWindow("hear");
}

export const startCircle = () => tellWindow("look");

if (typeof window !== "undefined") {
  onWindowSays((kind, text) => {
    if (kind === "picture") {
      if (text) useAssistant.setState({ shot: `data:image/png;base64,${text}` });
      else tell("Chưa chụp được cửa sổ, bấm lại nhé.");
    }
    if (!useAssistant.getState().listening) return;
    if (kind === "sofar") useAssistant.setState({ words: text });
    else if (kind === "level") useAssistant.setState({ level: Number(text) || 0 });
    else if (kind === "heard") finish(text, "Chưa nghe rõ, bấm mic nói lại nhé");
    else if (kind === "deaf") finish("", "Không mở được mic");
  });
}

/** Into the folder the chat works in, as the assistant only reads files there. Answers with its path. */
export async function savePicture(picture: string, about: ChatKind): Promise<string> {
  const film = about === "film" ? chatFilm() : openFilmName();
  const place = new URLSearchParams({ about, ...(film ? { film } : {}) });
  const data = picture.slice(picture.indexOf(",") + 1);
  const { path } = await agentJson<{ path: string }>(`pictures?${place}`, {
    method: "POST",
    body: JSON.stringify({ data }),
  });
  return path;
}

export const CIRCLED =
  "The person circled a part of this app's window; the request names the picture of it. Look at that picture first: the request is about what it shows.";
