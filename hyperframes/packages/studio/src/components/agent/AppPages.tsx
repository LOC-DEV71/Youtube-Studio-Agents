import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  ChartLineUp,
  FilmSlate,
  GearSix,
  House,
  Lightbulb,
  LockKey,
  MonitorPlay,
  NotePencil,
  type Icon as IconType,
} from "@phosphor-icons/react";
import { TEAM } from "../../../vite.agent.team";
import { Button, cn } from "../ui";
import { messageOf, useAgentStore, type AppPage } from "./agentStore";
import { lockAct, refreshLock, useLock } from "./lockStore";
import { NAV_BUTTON, NAV_CHOSEN } from "./navStyle";
import { AskDialog } from "./AskDialog";
import { FoldButton, useFolded } from "./FoldButton";
import { LockScreen } from "./LockScreen";
import { RemoteButton } from "./RemoteControl";
import { refreshUsage } from "./usageStore";
import { useIdeaChat } from "./chatStore";
import { openFilm } from "./filmActions";
import { WindowBar } from "./WindowBar";
import { AnalysisPage } from "./AnalysisPage";
import { AssistantPage } from "./AssistantPage";
import { AssistantButtons } from "./AssistantButtons";
import { HomePage } from "./HomePage";
import { IdeasPage } from "./IdeasPage";
import { NotesPage } from "./NotesPage";
import { ReminderCard, RemindersPage } from "./RemindersPage";
import { useReminders } from "./reminderStore";
import { SettingsPage } from "./SettingsPage";
import { UpdateCard } from "./UpdateCard";
import { isNewer, useUpdates, watchUpdates } from "./updateStore";
import { VideosPage } from "./VideosPage";

const USAGE_EVERY = 5 * 60_000;
const PAGES: { id: AppPage; title: string; icon: IconType }[] = [
  { id: "home", title: "Home", icon: House },
  { id: "ideas", title: "Ideas", icon: Lightbulb },
  { id: "studio", title: "Studio", icon: FilmSlate },
  { id: "videos", title: "Finished videos", icon: MonitorPlay },
  { id: "analysis", title: "Analysis", icon: ChartLineUp },
  { id: "reminders", title: "Reminders", icon: Bell },
  { id: "notes", title: "Notes", icon: NotePencil },
  { id: "settings", title: "Settings", icon: GearSix },
];

const BODIES: Record<Exclude<AppPage, "studio">, () => ReactNode> = {
  assistant: AssistantPage,
  home: HomePage,
  ideas: IdeasPage,
  videos: VideosPage,
  analysis: AnalysisPage,
  reminders: RemindersPage,
  notes: NotesPage,
  settings: SettingsPage,
};

/** Covers Studio, which stays loaded underneath with its film, undo history and running export. */
function PageOverStudio({ page }: { page: Exclude<AppPage, "studio"> }) {
  const root = useRef<HTMLDivElement>(null);
  const Body = BODIES[page];

  useEffect(() => {
    // Studio listens on the window: without this, Delete or Space here would edit or play the hidden film.
    const guard = (event: KeyboardEvent) => {
      const target = event.target as Element;
      // A note lies outside the page, and needs these two to close and to move around in.
      const forNote =
        ["Escape", "Tab"].includes(event.key) && target.closest?.('[aria-modal="true"]');
      if (!root.current?.contains(target) && !forNote) event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", guard, true);
    return () => window.removeEventListener("keydown", guard, true);
  }, []);

  return (
    <div
      ref={root}
      className="app-page absolute inset-0 z-100"
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Body />
    </div>
  );
}

/** Studio before a film is chosen. */
export function NoFilmOpen() {
  const { setPage } = useAgentStore.getState();
  return (
    <div className="grid h-full place-items-center">
      <div className="glass flex max-w-md flex-col items-center gap-4 p-10 text-center">
        <FilmSlate size={40} aria-hidden className="text-text-3" />
        <h2 className="text-xl font-semibold text-text-0">No film is open</h2>
        <p className="text-step-12 text-text-2">
          Open a saved idea and press Open the film, or click a film or a finished video.
        </p>
        <div className="flex gap-2">
          <Button variant="primary" onClick={() => setPage("ideas")}>
            Open the ideas chat
          </Button>
          <Button onClick={() => setPage("home")}>Choose a film</Button>
        </div>
      </div>
    </div>
  );
}

/** From an idea that already has its film, Studio means that film. */
function go(to: AppPage) {
  const { page, setPage } = useAgentStore.getState();
  const { film, running } = useIdeaChat.getState();
  if (to !== "studio" || page !== "ideas" || !film || running) return setPage(to);
  // The film may have been deleted since; Studio then stays as it was.
  openFilm(film).catch(() => setPage(to));
}

/** The person's wallpaper, blurred; a plain gradient when Windows has none to give. */
function Backdrop() {
  const [missing, setMissing] = useState(false);
  return (
    <div className="app-backdrop" aria-hidden>
      {!missing && <img src="/api/agent/wallpaper" alt="" onError={() => setMissing(true)} />}
    </div>
  );
}

/** The app around Studio: its pages on the left, the chosen one on the right. */
export function AppPages({ empty = false, children }: { empty?: boolean; children: ReactNode }) {
  const { page, provider, team } = useAgentStore();
  const { state: lock, error } = useLock();
  const due = useReminders(({ all }) => all.filter(({ now }) => now).length);
  const newer = useUpdates(({ state }) => isNewer(state));
  // Studio needs the width, so there the bar keeps only its icons.
  const editing = page === "studio" && !empty;
  const [folded, fold] = useFolded("pages");
  const narrow = editing || folded;
  const unlocked = lock?.unlocked === true;
  const roomy = !unlocked || !editing;

  useEffect(() => (unlocked ? watchUpdates() : undefined), [unlocked]);

  useEffect(() => {
    refreshLock().catch((failure) => useLock.setState({ error: messageOf(failure) }));
  }, []);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("app-roomy", roomy);
  }, [roomy]);
  useEffect(() => {
    if (!unlocked) return;
    // The whole team, so that a stand-in is known before it is needed.
    const wanted = team ? [...new Set([provider, ...TEAM])] : [provider];
    const refresh = () => wanted.forEach((account) => void refreshUsage(account));
    refresh();
    const timer = setInterval(refresh, USAGE_EVERY);
    return () => clearInterval(timer);
  }, [unlocked, provider, team]);

  return (
    <div className="relative isolate flex h-full w-full flex-col">
      <Backdrop />
      <WindowBar />
      <AskDialog />
      <div className="flex min-h-0 w-full flex-1">
        {/* Nothing of the films is drawn until the lock has answered. */}
        {!lock && <p className="p-6 text-step-12 text-danger-ink">{error}</p>}
        {lock && !unlocked && <LockScreen />}
        {lock && unlocked && (
          <>
            <nav
              aria-label="Pages"
              className={cn(
                "glass flex shrink-0 flex-col gap-1",
                editing ? "my-2 ml-2 w-14 p-2" : "m-4 p-3",
                !editing && (folded ? "w-[68px]" : "w-56"),
              )}
            >
              {!editing && (
                <div className={cn("mb-1 flex", folded && "justify-center")}>
                  <FoldButton
                    folded={folded}
                    onClick={fold}
                    open="Open the menu"
                    close="Close the menu"
                  />
                </div>
              )}
              <AssistantButtons narrow={narrow} />
              {PAGES.map(({ id, title, icon: PageIcon }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={title}
                  title={narrow ? title : undefined}
                  aria-current={id === page ? "page" : undefined}
                  onClick={() => go(id)}
                  className={cn(
                    NAV_BUTTON,
                    "relative",
                    narrow && "justify-center",
                    id === page && NAV_CHOSEN,
                  )}
                >
                  <PageIcon size={20} aria-hidden className="shrink-0" />
                  {!narrow && <span className="flex-1">{title}</span>}
                  {id === "reminders" && due > 0 && (
                    <span
                      role="img"
                      aria-label={`${due} việc đến hạn`}
                      className={cn("assistant-dot", narrow && "absolute right-1 top-1")}
                    />
                  )}
                  {id === "settings" && newer && (
                    <span
                      role="img"
                      aria-label="Có bản mới"
                      className={cn("assistant-dot", narrow && "absolute right-1 top-1")}
                    />
                  )}
                </button>
              ))}
              <RemoteButton narrow={narrow} />
              {lock.enabled && (
                <button
                  type="button"
                  aria-label="Lock the app"
                  title={narrow ? "Lock the app" : undefined}
                  onClick={() => void lockAct("close").then(() => window.location.reload())}
                  className={cn(NAV_BUTTON, narrow && "justify-center")}
                >
                  <LockKey size={20} aria-hidden className="shrink-0" />
                  {!narrow && <span>Lock the app</span>}
                </button>
              )}
            </nav>
            <div className="relative h-full min-w-0 flex-1">
              {/* Out of sight, not removed: it keeps its film, undo history and running export. Not
                `invisible`: the editor's panels switch visibility back on for themselves. */}
              <div
                className={cn("h-full", page !== "studio" && "opacity-0")}
                inert={page !== "studio"}
              >
                {children}
              </div>
              {page !== "studio" && <PageOverStudio key={page} page={page} />}
              <div className="side-cards">
                <ReminderCard />
                <UpdateCard />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
