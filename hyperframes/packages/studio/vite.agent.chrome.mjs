/** Opens a page in the Chrome profile signed in with the account named in the settings. */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The only pages this ever opens, by name, so no caller can pass an address. */
const PAGES = {
  flow: "https://labs.google/fx/tools/flow",
  extension: "https://claude.ai/chrome",
  apppasswords: "https://myaccount.google.com/apppasswords",
  youtube: "https://www.youtube.com/upload",
  freesound: "https://freesound.org/",
};

export function profileFor(account, localState) {
  const wanted = String(account ?? "")
    .trim()
    .toLowerCase();
  const profiles = Object.entries(localState.profile?.info_cache ?? {});
  return profiles.find(([, { user_name: user }]) => wanted && user?.toLowerCase() === wanted)?.[0];
}

/** On Freesound the words become a search for sounds that are free for any use. */
export function addressOf(page, words) {
  const url = Object.hasOwn(PAGES, page) && PAGES[page];
  if (!url) throw new Error("Unknown page.");
  if (page !== "freesound" || !words) return url;
  const search = { q: String(words).slice(0, 80), f: 'license:"Creative Commons 0"' };
  return `${url}search/?${new URLSearchParams(search)}`;
}

export async function openChrome(page, account, words) {
  const url = addressOf(page, words);
  const { LOCALAPPDATA = "", ProgramFiles = "", "ProgramFiles(x86)": x86 = "" } = process.env;
  const chrome = [ProgramFiles, x86, LOCALAPPDATA]
    .map((root) => join(root, "Google/Chrome/Application/chrome.exe"))
    .find((path) => existsSync(path));
  if (!chrome) throw new Error("Chrome was not found on this computer.");
  const state = join(LOCALAPPDATA, "Google/Chrome/User Data/Local State");
  const profile = profileFor(account, JSON.parse(await readFile(state, "utf8")));
  if (!profile) throw new Error("No Chrome profile is signed in with the account in the settings.");
  spawn(chrome, [`--profile-directory=${profile}`, url], { detached: true, stdio: "ignore" })
    .on("error", () => {})
    .unref();
  return { opened: url };
}
