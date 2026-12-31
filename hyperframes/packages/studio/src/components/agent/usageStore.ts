import { create } from "zustand";
import { persist } from "zustand/middleware";
import { TEAM, byQuota, tightest, type Member } from "../../../vite.agent.team";
import type { UsageLeft } from "../../../vite.agent.usage";
import { agentJson, messageOf, useAgentStore, type AgentProvider } from "./agentStore";

export type Account = AgentProvider | "elevenlabs";

interface UsageState {
  /** The last figures of each account, shown at once while newer ones are on their way. */
  found: Partial<Record<Account, UsageLeft[]>>;
  errors: Partial<Record<Account, string>>;
}

export const useUsage = create<UsageState>()(
  persist(() => ({ found: {}, errors: {} }), {
    name: "studio-usage",
    partialize: ({ found }) => ({ found }),
  }),
);

/** Claude's program needs about ten seconds to answer, so this is asked ahead of time. */
export async function refreshUsage(of: Account): Promise<void> {
  try {
    const next = await agentJson<UsageLeft[]>(`usage/${of}`);
    useUsage.setState(({ found, errors }) => ({
      // An empty answer from a program that was too slow must not wipe figures already known.
      found: { ...found, [of]: next.length ? next : (found[of] ?? []) },
      errors: { ...errors, [of]: undefined },
    }));
  } catch (error) {
    useUsage.setState(({ errors }) => ({ errors: { ...errors, [of]: messageOf(error) } }));
  }
}

/** With this little left, starting a job would only break it off. */
const EMPTY = 3;

export function isOut(provider: AgentProvider): boolean {
  return (tightest(useUsage.getState().found[provider]) ?? 100) <= EMPTY;
}

/** Who goes on when one is out of quota: signed in, not tried yet, with the most left. */
export function standIn(tried: AgentProvider[]): Member | undefined {
  const { team, status } = useAgentStore.getState();
  if (!team) return undefined;
  const { found } = useUsage.getState();
  const left = Object.fromEntries(TEAM.map((member) => [member, tightest(found[member])]));
  const free = TEAM.filter((member) => status?.[member].signedIn && !tried.includes(member));
  return byQuota(free, left)[0];
}
