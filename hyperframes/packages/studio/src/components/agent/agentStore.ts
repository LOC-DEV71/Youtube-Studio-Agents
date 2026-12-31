import type { MyVoice } from "./voices";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { AgentModel, MediaSource, VoiceSettings } from "../../../vite.agent";
import type { AgentProvider } from "../../../vite.agent.events";
import { tell } from "./ask";
import type { FilmStyle } from "./filmStyles";
import { studioApiFetch } from "../../utils/studioApiFetch";

export type { AgentProvider, MediaSource };

export interface AgentInfo {
  installed: boolean;
  signedIn: boolean;
  models: AgentModel[];
}

export type AppPage =
  | "assistant"
  | "home"
  | "ideas"
  | "studio"
  | "videos"
  | "analysis"
  | "reminders"
  | "notes"
  | "settings";

export interface YoutubeSettings {
  channel: string;
  footer: string;
  tags: string;
}

interface AgentState {
  provider: AgentProvider;
  model: Record<AgentProvider, string>;
  sources: MediaSource[];
  folder: string;
  /** Places the person wrote down themselves, one per line. */
  ownSources: string;
  /** The assistants hand work to each other when one is short of quota. */
  team: boolean;
  /** Claude opens Google Flow in the person's Chrome by itself. */
  flow: boolean;
  /** The Google account of the Chrome profile to open. Typed in by the person, kept in their settings file. */
  chromeAccount: string;
  /** Sound effects from Freesound, opened in a Chrome profile of its own choice. */
  freesound: boolean;
  soundAccount: string;
  voice: VoiceSettings;
  /** ElevenLabs voices added by hand, for every language the person makes films in. */
  myVoices: MyVoice[];
  /** What every upload repeats, for the assistant to write titles and descriptions with. */
  youtube: YoutubeSettings;
  /** What a new film starts with; null leaves it all to the assistant. */
  filmStyle: FilmStyle | null;
  page: AppPage;
  open: boolean;
  status: Record<AgentProvider, AgentInfo> | null;
  statusError: string | null;
  choose: (provider: AgentProvider) => void;
  chooseModel: (model: string) => void;
  toggleSource: (source: MediaSource) => void;
  setFolder: (folder: string) => void;
  setTeam: (team: boolean) => void;
  setFlow: (flow: boolean) => void;
  setChromeAccount: (chromeAccount: string) => void;
  setFreesound: (freesound: boolean) => void;
  setSoundAccount: (soundAccount: string) => void;
  setOwnSources: (ownSources: string) => void;
  setVoice: (voice: Partial<VoiceSettings>) => void;
  setMyVoices: (myVoices: MyVoice[]) => void;
  setYoutube: (youtube: Partial<YoutubeSettings>) => void;
  setFilmStyle: (filmStyle: FilmStyle | null) => void;
  setPage: (page: AppPage) => void;
  setOpen: (open: boolean) => void;
  checkStatus: () => Promise<void>;
}

const HEADERS = { "x-hyperframes-agent": "1" };
export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Every call to the assistant's server goes through here: a refusal becomes an Error with its reason. */
export async function agentFetch(path: string, init?: RequestInit): Promise<Response> {
  const response = await studioApiFetch(`/api/agent/${path}`, {
    ...init,
    headers: { ...HEADERS, "Content-Type": "application/json" },
  });
  if (!response.ok) throw new Error((await response.json()).error);
  return response;
}

export async function agentJson<T>(path: string, init?: RequestInit): Promise<T> {
  return (await agentFetch(path, init)).json();
}

/** In the person's own Chrome profile, where the account for that page is signed in. */
export function openInChrome(
  page: "flow" | "extension" | "youtube" | "apppasswords" | "freesound",
  account = useAgentStore.getState().chromeAccount,
): void {
  agentJson(`chrome/${page}`, { method: "POST", body: JSON.stringify({ account }) }).catch(tell);
}

/** The model the person picked, or the list's first when that one is not (or no longer) in it. */
export function listedModel(models: AgentModel[], picked: string): string {
  const known = models.length === 0 || models.some(({ value }) => value === picked);
  return known ? picked : (models[0]?.value ?? "");
}

/** Lasts for a reload, as when another film opens; a new window starts at Home. */
const PAGE = "studio-page";

/** The settings live in a file beside the films, so they outlast the browser's own storage. */
let settingsRead = false;
const settingsFile: StateStorage = {
  getItem: async () => {
    const kept = await agentJson<object | null>("settings");
    settingsRead = true;
    return kept && JSON.stringify(kept);
  },
  // Before the file has been read, writing would replace it with the defaults.
  setItem: async (_name, value) => {
    if (settingsRead) await agentJson("settings", { method: "POST", body: value });
  },
  removeItem: () => {},
};

// The app's settings and which page is open. What was said lives in chatStore.
export const useAgentStore = create<AgentState>()(
  persist(
    (set) => {
      return {
        provider: "claude",
        model: { claude: "", codex: "", gemini: "", deepseek: "" },
        team: true,
        sources: ["commons", "nasa", "archive"],
        folder: "",
        ownSources: "",
        flow: true,
        chromeAccount: "",
        freesound: true,
        soundAccount: "",
        voice: {
          engine: "kokoro",
          voice: "bm_george",
          speed: 1,
          elevenVoice: "",
          elevenModel: "eleven_multilingual_v2",
        },
        myVoices: [],
        youtube: { channel: "", footer: "", tags: "" },
        filmStyle: null,
        page: (sessionStorage.getItem(PAGE) as AppPage | null) ?? "assistant",
        open: false,
        status: null,
        statusError: null,
        choose: (provider) => set({ provider }),
        chooseModel: (model) =>
          set((state) => ({ model: { ...state.model, [state.provider]: model } })),
        toggleSource: (source) =>
          set(({ sources }) => ({
            sources: sources.includes(source)
              ? sources.filter((name) => name !== source)
              : [...sources, source],
          })),
        setFolder: (folder) => set({ folder: folder.trim().replace(/^"|"$/g, "") }),
        setTeam: (team) => set({ team }),
        setFlow: (flow) => set({ flow }),
        setChromeAccount: (chromeAccount) => set({ chromeAccount: chromeAccount.trim() }),
        setFreesound: (freesound) => set({ freesound }),
        setSoundAccount: (soundAccount) => set({ soundAccount: soundAccount.trim() }),
        setOwnSources: (ownSources) => set({ ownSources }),
        setVoice: (voice) => set((state) => ({ voice: { ...state.voice, ...voice } })),
        setMyVoices: (myVoices) => set({ myVoices }),
        setYoutube: (youtube) => set((state) => ({ youtube: { ...state.youtube, ...youtube } })),
        setFilmStyle: (filmStyle) => set({ filmStyle }),
        setPage: (page) => {
          sessionStorage.setItem(PAGE, page);
          set({ page });
        },
        setOpen: (open) => set({ open }),
        checkStatus: async () => {
          set({ statusError: null });
          try {
            const status = await agentJson<Record<AgentProvider, AgentInfo>>("status");
            // Codex's own default may be a model this account cannot use, and Gemini and DeepSeek
            // name none, so these start from one they list.
            set((state) => ({
              status,
              model: {
                claude: listedModel(status.claude.models, state.model.claude),
                codex: listedModel(status.codex.models, state.model.codex),
                gemini: listedModel(status.gemini.models, state.model.gemini),
                deepseek: listedModel(status.deepseek.models, state.model.deepseek),
              },
            }));
          } catch (error) {
            set({ statusError: messageOf(error) });
          }
        },
      };
    },
    {
      name: "studio-agent-settings",
      storage: createJSONStorage(() => settingsFile),
      partialize: ({
        provider,
        model,
        team,
        sources,
        folder,
        ownSources,
        flow,
        chromeAccount,
        freesound,
        soundAccount,
        voice,
        myVoices,
        youtube,
        filmStyle,
      }) => ({
        provider,
        model,
        team,
        sources,
        folder,
        ownSources,
        flow,
        chromeAccount,
        freesound,
        soundAccount,
        voice,
        myVoices,
        youtube,
        filmStyle,
      }),
    },
  ),
);
