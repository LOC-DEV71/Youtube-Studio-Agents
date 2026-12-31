import { useState } from "react";
import { Trash } from "@phosphor-icons/react";
import { Button, IconButton, Select, cn, fieldBase, fieldText } from "../ui";
import { useAgentStore } from "./agentStore";
import { agree } from "./ask";
import { inLanguage, LANGUAGES, languageName, voiceIdIn } from "./voices";

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className={cn(fieldBase, "h-10 min-w-0 flex-1 px-3 text-step-13")}>
      <input
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={fieldText}
      />
    </div>
  );
}

/** ElevenLabs voices the person adds by hand: a name of their own, the voice's id, its language. */
export function MyVoices({ disabled }: { disabled: boolean }) {
  const { myVoices, voice } = useAgentStore();
  const { setMyVoices, setVoice } = useAgentStore.getState();
  const [name, setName] = useState("");
  const [typed, setTyped] = useState("");
  const [language, setLanguage] = useState("vi");
  const id = voiceIdIn(typed);
  const known = myVoices.some((one) => one.id === id);

  const add = () => {
    if (!id || known || !name.trim()) return;
    setMyVoices([...myVoices, { id, name: name.trim().slice(0, 60), language }]);
    setName("");
    setTyped("");
  };

  return (
    <div data-no-translate className="flex flex-col gap-3">
      {myVoices.length > 0 && (
        <ul className="flex flex-col gap-1">
          {myVoices.map((one) => {
            const used = voice.engine === "elevenlabs" && voice.elevenVoice === one.id;
            return (
              <li key={one.id} className="flex items-center gap-2 rounded-md bg-hover px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-step-13 text-text-0">{one.name}</p>
                  <p className="truncate text-step-11 text-text-2">
                    {languageName(one.language)} · {one.id}
                  </p>
                </div>
                <Button
                  size="sm"
                  disabled={disabled || used}
                  onClick={() =>
                    setVoice({
                      ...inLanguage(voice, one.language, myVoices),
                      engine: "elevenlabs",
                      elevenVoice: one.id,
                    })
                  }
                >
                  {used ? "Đang dùng" : "Dùng"}
                </Button>
                <IconButton
                  size="sm"
                  aria-label={`Xóa giọng ${one.name}`}
                  icon={<Trash size={14} />}
                  disabled={disabled}
                  onClick={() =>
                    void agree("Xóa giọng này khỏi danh sách?", "Xóa", one.name).then((sure) => {
                      if (sure) setMyVoices(myVoices.filter(({ id }) => id !== one.id));
                    })
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <div className="flex gap-2">
          <Field label="Tên tự đặt, ví dụ: Kể chuyện Việt" value={name} onChange={setName} />
          <Field label="Voice ID" value={typed} onChange={setTyped} />
        </div>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <Select label="Ngôn ngữ" value={language} options={LANGUAGES} onCommit={setLanguage} />
          </div>
          <Button
            type="submit"
            variant="primary"
            disabled={disabled || !id || known || !name.trim()}
          >
            Thêm giọng
          </Button>
        </div>
        {typed.trim() && !id && (
          <p className="text-step-12 text-danger-ink">
            Voice ID chỉ gồm chữ và số, khoảng 20 ký tự.
          </p>
        )}
        {known && <p className="text-step-12 text-danger-ink">Giọng này đã có trong danh sách.</p>}
      </form>
      <p className="text-step-11 text-text-2">
        Lấy Voice ID trên elevenlabs.io: mở giọng, bấm nút ba chấm, chọn Copy voice ID.
      </p>
    </div>
  );
}
