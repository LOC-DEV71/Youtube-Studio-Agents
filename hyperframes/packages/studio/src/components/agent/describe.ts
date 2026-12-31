import { useAgentStore } from "./agentStore";

/** What goes along with every request of an idea. */
export const describe = () => {
  const { channel } = useAgentStore.getState().youtube;
  return channel ? `Channel: ${channel}` : "";
};

/** The film's own chat, written to from this page: what goes with a film is asked for here too. */
export const describeFilm = () => {
  const { channel, footer, tags } = useAgentStore.getState().youtube;
  return [
    "Written on the Ideas page, which shares this chat with the film. Besides changes to the film, the person asks here for what goes with it: title, YouTube description, chapters, thumbnail ideas, subtitles as .srt, a next episode. Take facts, words and times from the film's own files, save each such text as a file of its own in this folder (mo-ta-youtube.md, phu-de.srt), name it in your answer, and leave the film as it is unless asked to change it.",
    channel && `Channel: ${channel}`,
    footer && `Every description ends with: ${footer}`,
    tags && `Usual tags: ${tags}`,
  ]
    .filter(Boolean)
    .join("\n");
};
