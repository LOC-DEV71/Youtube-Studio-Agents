/** The Windows app around this page. A browser has none of this and keeps its own title bar. */
interface Around {
  youtubeCreateWindow?: boolean;
  /** What this version of the app can do besides showing the page: "look hear". */
  youtubeCreateCan?: string;
  chrome?: {
    webview?: {
      postMessage: (wish: string) => void;
      addEventListener: (type: "message", heard: (event: MessageEvent) => void) => void;
    };
  };
}
const around = () => window as unknown as Around;

export const inAppWindow = () => around().youtubeCreateWindow === true;
export const windowCan = (what: "look" | "hear") =>
  around().youtubeCreateCan?.split(" ").includes(what) === true;
export const tellWindow = (
  wish: "bar" | "nobar" | "close" | "min" | "max" | "look" | "hear" | "hush",
) => around().chrome?.webview?.postMessage(wish);

/** What the app says comes as "kind:text". */
export function onWindowSays(heard: (kind: string, text: string) => void): void {
  around().chrome?.webview?.addEventListener("message", ({ data }) => {
    if (typeof data !== "string") return;
    const at = data.indexOf(":");
    if (at > 0) heard(data.slice(0, at), data.slice(at + 1));
  });
}
