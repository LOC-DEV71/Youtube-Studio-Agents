import type { AgentModel } from "../../../vite.agent";
import type { AgentInfo, AgentProvider } from "./agentStore";

export { AGENT_NAMES as NAMES } from "../../../vite.agent.events";
export const PROVIDERS: AgentProvider[] = ["claude", "codex", "gemini", "deepseek"];

export function stateOf(info: AgentInfo | undefined): string {
  if (!info) return "Checking…";
  if (!info.installed) return "Not installed";
  return info.signedIn ? "Signed in" : "Not signed in";
}

export const nameOf = ({ label }: AgentModel) => label.replace("Default: ", "");

/** The default is often listed a second time under its own name; that copy is left out unless it is the chosen one. */
export function shownModels(models: AgentModel[], chosen: string): AgentModel[] {
  const usual = models.find(({ value }) => !value);
  return models.filter(
    (model) =>
      !usual || model === usual || model.value === chosen || nameOf(model) !== nameOf(usual),
  );
}
