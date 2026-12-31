import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ArrowsClockwise,
  DownloadSimple,
  GoogleDriveLogo,
  Images,
  LockKey,
  Microphone,
  PaintBrush,
  Robot,
  YoutubeLogo,
  type Icon,
} from "@phosphor-icons/react";
import { Button, Input, Select, Slider, Toggle, cn } from "../ui";
import { AgentLogo } from "./AgentLogo";
import { NAMES, PROVIDERS, stateOf } from "./agentNames";
import { NAV_BUTTON, NAV_CHOSEN } from "./navStyle";
import type { VoiceSettings } from "../../../vite.agent";
import { UsageLeftList } from "./UsageLeftList";
import { DriveSettings } from "./DriveSettings";
import { LockSettings } from "./LockSettings";
import { MyVoices } from "./MyVoices";
import { UpdateSettings } from "./UpdateSettings";
import { YoutubeNumbers } from "./YoutubeNumbers";
import {
  elevenOptions,
  LANGUAGES,
  LOCAL_VOICES,
  inLanguage,
  modelOptions,
  type ElevenLabsAccount,
} from "./voices";
import { StyleSettings } from "./StylePicker";
import { useAssistantBusy, useFilmChat } from "./chatStore";
import {
  agentFetch,
  agentJson,
  messageOf,
  openInChrome,
  useAgentStore,
  type AgentProvider,
  type MediaSource,
} from "./agentStore";

const SIGN_IN: Partial<Record<AgentProvider, string>> = {
  claude: "claude auth login",
  codex: "codex login",
  gemini: "agy login",
};
const PLACES: { id: MediaSource; title: string; about: string }[] = [
  {
    id: "folder",
    title: "A folder on this computer",
    about: "Your own pictures and clips, such as those made in Google Flow.",
  },
  { id: "commons", title: "Wikimedia Commons", about: "History, science, places, artefacts." },
  { id: "nasa", title: "NASA", about: "Space and Earth pictures and films." },
  { id: "archive", title: "Internet Archive", about: "Old films and archive footage." },
];

const ENGINES = [
  { value: "kokoro", label: "Kokoro (free, on this computer)" },
  { value: "elevenlabs", label: "ElevenLabs (your account)" },
];

const AREA =
  "w-full resize-y rounded-md border border-border-strong bg-bg-1 px-2.5 py-2 text-step-12 text-text-0";

/** A tall one stands beside two others. */
function Section({
  title,
  tall,
  children,
}: {
  title: string;
  tall?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cn("glass flex flex-col gap-3 p-6", tall && "settings-tall")}>
      <h3 className="text-step-13 font-semibold text-text-0">{title}</h3>
      {children}
    </section>
  );
}

/** The key goes to this computer's own server and stays there; the page only learns whether there is one. */
function KeyField({
  label,
  saved,
  busy,
  onSave,
}: {
  label: string;
  saved: boolean;
  busy: boolean;
  onSave: (key: string) => Promise<unknown>;
}) {
  const [key, setKey] = useState("");
  return (
    <div className="flex items-center gap-2">
      <input
        type="password"
        autoComplete="off"
        aria-label={label}
        placeholder={saved ? "Key saved. Paste another to replace it" : "Paste your API key"}
        value={key}
        onChange={(event) => setKey(event.target.value)}
        className="h-ctl min-w-0 flex-1 rounded-md border border-border-input bg-input px-2 text-step-12 text-text-0"
      />
      <Button
        onClick={() => void onSave(key).then(() => setKey(""))}
        disabled={busy || !key.trim()}
      >
        {busy ? "Checking…" : "Save key"}
      </Button>
      {saved && (
        <Button onClick={() => void onSave("")} disabled={busy}>
          Forget key
        </Button>
      )}
    </div>
  );
}

function DeepSeekKey({ saved, disabled }: { saved: boolean; disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (key: string) => {
    setBusy(true);
    setError(null);
    try {
      await agentJson("deepseek", { method: "POST", body: JSON.stringify({ key }) });
      await useAgentStore.getState().checkStatus();
    } catch (failure) {
      setError(messageOf(failure));
    }
    setBusy(false);
  };
  return (
    <>
      <p className="text-step-12 text-text-2">
        DeepSeek has no sign-in here: it needs an API key from platform.deepseek.com and charges
        your DeepSeek balance for what it uses.
      </p>
      <KeyField label="DeepSeek API key" saved={saved} busy={busy || disabled} onSave={save} />
      {error && <p className="text-step-12 text-danger-ink">{error}</p>}
    </>
  );
}

/** What each assistant can use here besides its own tools. Claude and DeepSeek share one set. */
const SHARED = ["Fact checking", "Motion and scene changes", "Captions", "Visual design", "Charts"];
const ADDONS: Record<AgentProvider, string[]> = {
  claude: ["Blender 3D", ...SHARED, "Google Flow in Chrome"],
  codex: [
    "Blender 3D",
    "Fact checking",
    "Motion and scene changes",
    "Captions",
    "Charts and maps",
    "Making pictures",
    "Sound and music",
  ],
  gemini: ["Blender 3D", ...SHARED, "Making pictures"],
  deepseek: SHARED,
};

function AssistantTab() {
  const running = useAssistantBusy();
  const { provider, model, status, statusError, team } = useAgentStore();
  const { choose, chooseModel, checkStatus, setTeam } = useAgentStore.getState();
  const info = status?.[provider];
  const [checking, setChecking] = useState(false);
  const listed = info?.models ?? [];
  // Codex names no default of its own; a model picked earlier may since have left the list.
  const models = [
    ...(listed.some(({ value }) => !value) ? [] : [{ value: "", label: "Default model" }]),
    ...listed,
  ];
  const picked = models.find(({ value }) => value === model[provider]);

  const update = async () => {
    setChecking(true);
    await checkStatus();
    setChecking(false);
  };
  return (
    <>
      <Section title="Assistant">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Assistant">
          {PROVIDERS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={provider === id}
              disabled={running}
              onClick={() => choose(id)}
              className={cn(
                "flex items-center gap-3 rounded-md border px-2.5 py-2 text-left disabled:opacity-60",
                provider === id
                  ? "border-transparent bg-accent"
                  : "border-transparent bg-hover hover:bg-press",
              )}
            >
              <AgentLogo of={id} className="size-8" />
              <span className="min-w-0">
                <span className="block text-step-12 font-semibold text-text-0" data-no-translate>
                  {NAMES[id]}
                </span>
                <span className="block text-step-11 text-text-2">{stateOf(status?.[id])}</span>
              </span>
            </button>
          ))}
        </div>
        {provider === "deepseek" && (
          <DeepSeekKey saved={info?.signedIn === true} disabled={running || checking} />
        )}
        {info && !info.signedIn && SIGN_IN[provider] && (
          <p className="text-step-12 text-text-2">
            <span>Sign in from a terminal, then press Check again:</span>{" "}
            <code>{SIGN_IN[provider]}</code>
          </p>
        )}
        {statusError && <p className="text-step-12 text-danger-ink">{statusError}</p>}
        <Button size="sm" onClick={() => void update()} disabled={running || checking}>
          {checking ? "Checking…" : "Check again"}
        </Button>
      </Section>
      <Section title="What is left">
        <UsageLeftList of={provider} again={status} />
        <div className="flex items-start gap-3 border-t border-border pt-3">
          <div className="min-w-0 flex-1">
            <p className="text-step-12 text-text-0">Work as a team</p>
            <p className="text-step-11 text-text-2">
              When one is short of quota, Claude, Codex and Gemini call each other in: for pictures,
              for part of the work, or to finish it. DeepSeek is never called in, as it costs money.
            </p>
          </div>
          <Toggle label="Work as a team" checked={team} onCommit={setTeam} disabled={running} />
        </div>
      </Section>
      <Section title="Add-ons">
        <ul className="flex flex-wrap gap-2">
          {ADDONS[provider].map((name) => (
            <li key={name} className="rounded-full bg-hover px-3 py-1.5 text-step-12 text-text-1">
              {name}
            </li>
          ))}
        </ul>
        {provider === "deepseek" && (
          <p className="text-step-12 text-text-2">
            DeepSeek may not run programs here: for Blender and Google Flow it asks another
            assistant.
          </p>
        )}
      </Section>
      <Section title="Model">
        <div className="flex items-center gap-2">
          <Select
            label="Model"
            className="min-w-0 flex-1"
            value={picked?.value ?? ""}
            options={models}
            onCommit={chooseModel}
            disabled={running}
          />
          <Button
            icon={<ArrowsClockwise size={14} />}
            onClick={() => void update()}
            disabled={running || checking}
          >
            {checking ? "Updating…" : "Update list"}
          </Button>
        </div>
        {picked && "about" in picked && picked.about && (
          <p className="text-step-12 text-text-2">{picked.about}</p>
        )}
      </Section>
    </>
  );
}

function SoundSection() {
  const running = useAssistantBusy();
  const { freesound, soundAccount } = useAgentStore();
  const { setFreesound, setSoundAccount } = useAgentStore.getState();
  return (
    <Section title="Sound effects from Freesound">
      <label className="flex flex-col gap-1 text-step-12 text-text-0">
        <span>Google account of the Chrome that opens Freesound</span>
        <Input
          type="email"
          aria-label="Google account of the Chrome that opens Freesound"
          placeholder="name@gmail.com"
          value={soundAccount}
          onCommit={setSoundAccount}
          disabled={running}
        />
      </label>
      <div className="flex items-start gap-3">
        <p className="min-w-0 flex-1 text-step-12 text-text-2">
          Only sounds that are free for any use, also to earn money. Each is kept on the shelf for
          later films.
        </p>
        <Toggle label="Freesound" checked={freesound} onCommit={setFreesound} disabled={running} />
      </div>
      {freesound && (
        <>
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-step-12 text-text-2">
            <li>
              Press Open Freesound, then sign in or make a free account there. Once is enough.
            </li>
            <li>The assistant opens the searches it needs. Press Download on the ones you like.</li>
            <li>Tell the assistant it is done: it brings them into the film by itself.</li>
            <li>With the Claude extension in that Chrome, Claude can press Download itself.</li>
          </ol>
          <div className="mt-auto flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={!soundAccount}
              onClick={() => openInChrome("freesound", soundAccount)}
            >
              Open Freesound
            </Button>
            <Button
              disabled={!soundAccount}
              onClick={() => openInChrome("extension", soundAccount)}
            >
              Get the Claude extension
            </Button>
          </div>
        </>
      )}
    </Section>
  );
}

function MediaTab() {
  const running = useAssistantBusy();
  const { sources, folder, ownSources, flow, chromeAccount, provider } = useAgentStore();
  const { toggleSource, setFolder, setFlow, setChromeAccount, setOwnSources } =
    useAgentStore.getState();
  const folderOn = sources.includes("folder");
  return (
    <>
      <Section title="Google Flow">
        <label className="flex flex-col gap-1 text-step-12 text-text-0">
          <span>Google account of the Chrome to open</span>
          <Input
            type="email"
            aria-label="Google account of the Chrome to open"
            placeholder="name@gmail.com"
            value={chromeAccount}
            onCommit={setChromeAccount}
            disabled={running}
          />
        </label>
        <div className="flex items-start gap-3">
          <p className="min-w-0 flex-1 text-step-12 text-text-2">
            The assistant opens Flow in your Chrome, makes the clips and brings them into the film
            without asking. This uses your Flow credits.
          </p>
          <Toggle label="Google Flow" checked={flow} onCommit={setFlow} disabled={running} />
        </div>
        {flow && (
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-step-12 text-text-2">
            <li>
              Press the button below and install the Claude extension in the Chrome that opens.
            </li>
            <li>Sign in to the extension with the same Claude account as on this computer.</li>
            <li>Keep that Chrome window open while the assistant works.</li>
          </ol>
        )}
        {flow && provider !== "claude" && (
          <p className="text-step-12 text-danger-ink">Only Claude can open Chrome.</p>
        )}
        {flow && (
          <Button onClick={() => openInChrome("extension")}>Get the Claude extension</Button>
        )}
      </Section>
      <SoundSection />
      <Section title="Where to get pictures and video">
        <div className="grid gap-x-10 gap-y-3 @4xl:grid-cols-2">
          {PLACES.map(({ id, title, about }) => (
            <div key={id} className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-step-12 text-text-0">{title}</p>
                <p className="text-step-11 text-text-2">{about}</p>
              </div>
              <Toggle
                label={title}
                checked={sources.includes(id)}
                onCommit={() => toggleSource(id)}
                disabled={running}
              />
            </div>
          ))}
        </div>
        {folderOn && (
          <Input
            aria-label="Folder path"
            placeholder="Paste the folder path"
            value={folder}
            invalid={!folder}
            onCommit={setFolder}
            disabled={running}
          />
        )}
        <label className="flex flex-col gap-1">
          <span className="text-step-12 text-text-0">Your own sources, one per line</span>
          <textarea
            rows={4}
            value={ownSources}
            onChange={(event) => setOwnSources(event.target.value)}
            placeholder="Google Flow, Chrome profile for films"
            disabled={running}
            className="w-full resize-y rounded-md border border-border-strong bg-bg-1 px-2.5 py-2 text-step-12 text-text-0"
          />
          <span className="text-step-11 text-text-2">
            The assistant cannot open these by itself. It writes the prompt or search words, you
            fetch the file and put it in your folder.
          </span>
        </label>
        <p className="text-step-11 text-text-2">
          Whatever is used is saved in the film's assets folder, with its source in NGUON.txt.
        </p>
      </Section>
    </>
  );
}

function ElevenLabs({ disabled }: { disabled: boolean }) {
  const { voice, myVoices } = useAgentStore();
  const { setVoice } = useAgentStore.getState();
  const [account, setAccount] = useState<ElevenLabsAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (init?: RequestInit) => {
      setBusy(true);
      setError(null);
      try {
        const next = await agentJson<ElevenLabsAccount>("elevenlabs", init);
        setAccount(next);
        const { voice, myVoices } = useAgentStore.getState();
        const { elevenVoice } = voice;
        const known = [...next.voices.map(({ value }) => value), ...myVoices.map(({ id }) => id)];
        if (next.voices.length && !known.includes(elevenVoice ?? ""))
          setVoice({ elevenVoice: next.voices[0].value });
      } catch (failure) {
        setError(messageOf(failure));
      } finally {
        setBusy(false);
      }
    },
    [setVoice],
  );
  useEffect(() => void load(), [load]);
  const send = (value: string) => load({ method: "POST", body: JSON.stringify({ key: value }) });

  return (
    <>
      <p className="text-step-12 text-text-2">
        ElevenLabs reads online and uses the credits of your ElevenLabs account, also when you
        listen to a sample.
      </p>
      <KeyField
        label="ElevenLabs API key"
        saved={account?.hasKey === true}
        busy={busy}
        onSave={send}
      />
      {error && <p className="text-step-12 text-danger-ink">{error}</p>}
      {account?.hasKey && (
        <>
          <UsageLeftList of="elevenlabs" again={account} />
          <Select
            label="Voice"
            value={voice.elevenVoice ?? ""}
            options={elevenOptions(voice.language ?? "en", myVoices, account.voices)}
            onCommit={(elevenVoice) => setVoice({ elevenVoice })}
            disabled={disabled}
          />
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Select
                label="Model"
                value={voice.elevenModel ?? ""}
                options={modelOptions(voice.language ?? "en", account.models)}
                onCommit={(elevenModel) => setVoice({ elevenModel })}
                disabled={disabled}
              />
            </div>
            <Button
              icon={<ArrowsClockwise size={14} />}
              disabled={busy}
              onClick={() => void load()}
            >
              Update the list
            </Button>
          </div>
          {account.modelsError && (
            <div className="text-step-12 text-text-2">
              <p className="text-danger-ink">{account.modelsError}</p>
              <p>Until then these are the models named in the ElevenLabs documentation.</p>
            </div>
          )}
        </>
      )}
    </>
  );
}

/** One line to try a voice with, in its own language. */
const SAMPLES: Record<string, string> = {
  en: "For two thousand years, it lay on the sea floor. Nobody knew what it was.",
  vi: "Suốt hai nghìn năm, nó nằm dưới đáy biển. Không ai biết nó là gì.",
  de: "Zweitausend Jahre lag es auf dem Meeresgrund. Niemand wusste, was es war.",
  fr: "Pendant deux mille ans, il est resté au fond de la mer. Personne ne savait ce que c'était.",
  es: "Durante dos mil años estuvo en el fondo del mar. Nadie sabía qué era.",
};

function VoiceTab() {
  const running = useAssistantBusy();
  const { voice, myVoices } = useAgentStore();
  const { setVoice } = useAgentStore.getState();
  const language = voice.language ?? "en";
  const [typed, setText] = useState<string | null>(null);
  const text = typed ?? SAMPLES[language] ?? SAMPLES.en;
  const [sample, setSample] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => void (sample && URL.revokeObjectURL(sample)), [sample]);

  const listen = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await agentFetch("voice", {
        method: "POST",
        body: JSON.stringify({ text, ...voice }),
      });
      setSample(URL.createObjectURL(await response.blob()));
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Section title="Narrator" tall>
        <p className="text-step-12 text-text-2">
          What a new film starts with. Each film can have its own language and voice.
        </p>
        <Select
          label="Language"
          value={language}
          options={LANGUAGES}
          onCommit={(next) => setVoice(inLanguage(voice, next, myVoices))}
          disabled={running}
        />
        <Select
          label="Voice engine"
          value={voice.engine}
          options={language === "en" ? ENGINES : ENGINES.slice(1)}
          onCommit={(engine) => setVoice({ engine: engine as VoiceSettings["engine"] })}
          disabled={running}
        />
        {voice.engine === "elevenlabs" ? (
          <ElevenLabs disabled={running} />
        ) : (
          <>
            <p className="text-step-12 text-text-2">
              Kokoro runs on this computer: free, no sign-in, no limit.
            </p>
            <Select
              label="Voice"
              value={voice.voice}
              options={LOCAL_VOICES}
              onCommit={(next) => setVoice({ voice: next })}
              disabled={running}
            />
          </>
        )}
        <div className="flex items-center gap-3">
          <span className="text-step-12 text-text-0">Speed</span>
          <Slider
            label="Speed"
            className="flex-1"
            value={voice.speed}
            min={0.7}
            max={1.3}
            step={0.05}
            onCommit={(speed) => setVoice({ speed: Math.round(speed * 100) / 100 })}
            disabled={running}
          />
          <span className="w-10 text-right text-step-12 text-text-2" data-no-translate>
            {voice.speed}x
          </span>
        </div>
      </Section>
      <Section title="My ElevenLabs voices">
        <MyVoices disabled={running} />
      </Section>
      <Section title="Try it">
        <textarea
          aria-label="Text to read"
          rows={3}
          maxLength={500}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className={AREA}
        />
        <Button variant="primary" onClick={() => void listen()} disabled={busy || !text.trim()}>
          {busy ? "Reading…" : "Listen"}
        </Button>
        {error && <p className="text-step-12 text-danger-ink">{error}</p>}
        {sample && <audio controls autoPlay src={sample} className="w-full" />}
      </Section>
    </>
  );
}

function YoutubeTab() {
  const running = useAssistantBusy();
  const { youtube, status, provider } = useAgentStore();
  const { setYoutube, setPage, setOpen } = useAgentStore.getState();

  const write = () => {
    setPage("studio");
    setOpen(true);
    void useFilmChat.getState().ask(
      "Viết tiêu đề, mô tả và thẻ để đăng phim này lên YouTube, lưu vào youtube.txt",
      `Read the film's compositions and assets/NGUON.txt if it exists. Write youtube.txt in this folder, in the language of the film: three title choices under 70 characters that the film really delivers on, a description, a "Sources" part with every credit from NGUON.txt, and tags. State hypotheses as hypotheses. Do not change the film.
Channel: ${youtube.channel || "(no name yet)"}
End every description with: ${youtube.footer || "(nothing)"}
Usual tags: ${youtube.tags || "(none)"}`,
    );
  };

  return (
    <>
      <YoutubeNumbers />
      <Section title="Channel">
        <Input
          aria-label="Channel name"
          placeholder="Channel name"
          value={youtube.channel}
          onCommit={(channel) => setYoutube({ channel })}
        />
        <label className="flex flex-col gap-1 text-step-12 text-text-0">
          <span>End of every description</span>
          <textarea
            rows={4}
            value={youtube.footer}
            onChange={(event) => setYoutube({ footer: event.target.value })}
            className={AREA}
          />
        </label>
        <label className="flex flex-col gap-1 text-step-12 text-text-0">
          <span>Usual tags, separated by commas</span>
          <textarea
            rows={2}
            value={youtube.tags}
            onChange={(event) => setYoutube({ tags: event.target.value })}
            className={AREA}
          />
        </label>
      </Section>
      <Section title="Publish this film">
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-step-12 text-text-2">
          <li>Export the film.</li>
          <li>Let the assistant write the title, description and tags into youtube.txt.</li>
          <li>Open YouTube, drop the MP4 in and paste the text.</li>
        </ol>
        <div className="mt-auto flex flex-wrap gap-2">
          <Button onClick={write} disabled={running || !status?.[provider].signedIn}>
            Write title and description
          </Button>
          <Button variant="primary" onClick={() => openInChrome("youtube")}>
            Open YouTube upload page
          </Button>
        </div>
      </Section>
    </>
  );
}

const TABS: { id: string; title: string; icon: Icon; Body: () => ReactNode }[] = [
  { id: "assistant", title: "AI assistant", icon: Robot, Body: AssistantTab },
  { id: "media", title: "Pictures and video", icon: Images, Body: MediaTab },
  { id: "style", title: "Film style", icon: PaintBrush, Body: StyleSettings },
  { id: "voice", title: "Narration", icon: Microphone, Body: VoiceTab },
  { id: "youtube", title: "YouTube", icon: YoutubeLogo, Body: YoutubeTab },
  { id: "drive", title: "Google Drive", icon: GoogleDriveLogo, Body: DriveSettings },
  { id: "lock", title: "App lock", icon: LockKey, Body: LockSettings },
  { id: "updates", title: "Updates", icon: DownloadSimple, Body: UpdateSettings },
];

/** A new topic is one more entry in TABS. */
export function SettingsPage() {
  const [tab, setTab] = useState("assistant");
  const { checkStatus } = useAgentStore.getState();
  const { title, Body } = TABS.find(({ id }) => id === tab) ?? TABS[0];

  useEffect(() => {
    if (!useAgentStore.getState().status) void checkStatus();
  }, [checkStatus]);

  return (
    <div className="h-full overflow-y-auto px-8 py-4">
      <div className="@container flex flex-col gap-4">
        <nav aria-label="Settings" className="glass flex shrink-0 flex-wrap gap-1 p-1.5">
          {TABS.map(({ id, title: name, icon: TabIcon }) => (
            <button
              key={id}
              type="button"
              aria-current={id === tab ? "page" : undefined}
              onClick={() => setTab(id)}
              // One row when it fits; else rows of four, or of two, the last one filled out.
              className={cn(
                NAV_BUTTON,
                "grow basis-[40%] justify-center gap-2 px-2 @lg:basis-[22%] @min-[52rem]:basis-auto",
                id === tab && NAV_CHOSEN,
              )}
            >
              <TabIcon size={18} aria-hidden className="shrink-0" />
              <span className="whitespace-nowrap">{name}</span>
            </button>
          ))}
        </nav>
        <h2 className="sr-only">{title}</h2>
        <div className="settings-grid">
          <Body />
        </div>
      </div>
    </div>
  );
}
