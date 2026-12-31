import { useState } from "react";
import { SidebarSimple } from "@phosphor-icons/react";
import { IconButton } from "../ui";

/** Whether a side panel is folded away, remembered for the next visit. */
export function useFolded(panel: string): [boolean, () => void] {
  const key = `studio-folded-${panel}`;
  const [folded, setFolded] = useState(() => localStorage.getItem(key) === "1");
  return [
    folded,
    () => {
      localStorage.setItem(key, folded ? "0" : "1");
      setFolded(!folded);
    },
  ];
}

export function FoldButton({
  folded,
  onClick,
  open,
  close,
}: {
  folded: boolean;
  onClick: () => void;
  /** What the button says while the panel is folded, and while it is open. */
  open: string;
  close: string;
}) {
  return (
    <IconButton
      aria-label={folded ? open : close}
      title={folded ? open : close}
      aria-expanded={!folded}
      icon={<SidebarSimple size={20} />}
      onClick={onClick}
    />
  );
}
