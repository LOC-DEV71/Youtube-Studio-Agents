import { useEffect } from "react";
import { Select } from "../ui";
import type { VoiceSettings } from "../../../vite.agent";
import { useAgentStore } from "./agentStore";
import {
  elevenOptions,
  inLanguage,
  LANGUAGES,
  LOCAL_VOICES,
  modelOptions,
  useAccountVoices,
} from "./voices";

/** Language, then who reads: the free voice on this computer or ElevenLabs. */
export function VoicePicker({
  value,
  onChange,
}: {
  value: VoiceSettings;
  onChange: (voice: VoiceSettings) => void;
}) {
  const { language = "en", engine, voice, elevenVoice = "", elevenModel = "" } = value;
  const mine = useAgentStore((state) => state.myVoices);
  const { voices, models, load } = useAccountVoices();
  const eleven = engine === "elevenlabs";
  useEffect(() => {
    // Without the account's list the person's own voices are still there.
    if (eleven && !voices.length) load().catch(() => {});
  }, [eleven, voices.length, load]);
  const options = elevenOptions(language, mine, voices);
  const chosen = options.some((option) => option.value === elevenVoice) ? elevenVoice : "";
  const own = mine.some((one) => one.language === language);

  return (
    <div data-no-translate className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 text-step-12 text-text-1">
        <span>Ngôn ngữ của phim</span>
        <Select
          label="Ngôn ngữ của phim"
          value={language}
          options={LANGUAGES}
          onCommit={(next) => onChange(inLanguage(value, next, mine))}
        />
      </div>
      <div className="flex flex-col gap-1 text-step-12 text-text-1">
        <span>Giọng đọc</span>
        <Select
          label="Giọng đọc"
          value={engine}
          options={[
            ...(language === "en"
              ? [{ value: "kokoro", label: "Trên máy (Kokoro, miễn phí)" }]
              : []),
            { value: "elevenlabs", label: "ElevenLabs (trừ credit)" },
          ]}
          onCommit={(next) => onChange({ ...value, engine: next as VoiceSettings["engine"] })}
        />
        {eleven ? (
          <>
            <Select
              label="Người đọc"
              value={chosen}
              options={chosen ? options : [{ value: "", label: "Chọn người đọc" }, ...options]}
              onCommit={(next) => onChange({ ...value, elevenVoice: next })}
            />
            <Select
              label="Model"
              value={elevenModel}
              options={modelOptions(language, models)}
              onCommit={(next) => onChange({ ...value, elevenModel: next })}
            />
          </>
        ) : (
          <Select
            label="Người đọc"
            value={voice}
            options={LOCAL_VOICES}
            onCommit={(next) => onChange({ ...value, voice: next })}
          />
        )}
      </div>
      {language !== "en" && (
        <p className="text-step-11 text-text-2">
          Giọng trên máy chỉ đọc tiếng Anh, nên tiếng này dùng ElevenLabs.
          {!own && " Thêm giọng riêng cho tiếng này ở Cài đặt, mục Giọng đọc."}
        </p>
      )}
    </div>
  );
}
