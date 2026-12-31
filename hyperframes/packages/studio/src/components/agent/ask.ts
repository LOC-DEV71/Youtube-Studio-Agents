import { create } from "zustand";
import type { VoiceSettings } from "../../../vite.agent";
import { toVietnamese } from "../../i18n/dictionary";

export interface Choice {
  id: string;
  label: string;
  /** Can be pressed only once something is typed. */
  needsText?: boolean;
}

interface Asked {
  title: string;
  text?: string;
  /** Adds a text field with this hint. */
  input?: string;
  /** Adds the choice of language and narrator, starting from this one. */
  voice?: VoiceSettings;
  /** The last one is the main one: Enter presses it. */
  choices: Choice[];
}

type Answer = { choice: string; text: string; voice?: VoiceSettings } | null;

export interface Question extends Asked {
  key: number;
  answer: (answer: Answer) => void;
}

export const useAsk = create<{ waiting: Question[] }>(() => ({ waiting: [] }));
let count = 0;

/** Asks in the app's own window instead of the browser's. Null when the person closes it. */
export function ask(question: Asked): Promise<Answer> {
  return new Promise((resolve) => {
    const key = ++count;
    const answer = (given: Answer) => {
      useAsk.setState(({ waiting }) => ({ waiting: waiting.filter((one) => one.key !== key) }));
      resolve(given);
    };
    useAsk.setState(({ waiting }) => ({ waiting: [...waiting, { ...question, key, answer }] }));
  });
}

/** True when the person agrees. */
export async function agree(title: string, yes: string, text?: string): Promise<boolean> {
  const choices = [
    { id: "no", label: "Thôi" },
    { id: "yes", label: yes },
  ];
  return (await ask({ title, text, choices }))?.choice === "yes";
}

export function tell(error: unknown): void {
  const said = error instanceof Error ? error.message : String(error);
  const text = toVietnamese(said) ?? said;
  void ask({ title: "Có trục trặc", text, choices: [{ id: "ok", label: "Đã hiểu" }] });
}
