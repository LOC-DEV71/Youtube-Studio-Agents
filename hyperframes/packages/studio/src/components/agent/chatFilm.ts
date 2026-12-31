import { create } from "zustand";
import { openFilmName } from "./filmActions";

/** The film whose chat is on screen when it is not the one Studio has open: reading a chat opens no film. */
export const useChatFilm = create<{ other?: string }>(() => ({}));

/** The film the film chat talks about and works on. */
export const chatFilm = () => useChatFilm.getState().other ?? openFilmName();
