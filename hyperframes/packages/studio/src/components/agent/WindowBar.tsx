import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CornersIn, CornersOut, Minus, Plus, X } from "@phosphor-icons/react";
import { inAppWindow, tellWindow } from "./appWindow";
import { APP_VERSION } from "./version";

const DOTS = [
  { wish: "close", title: "Close the window", icon: X },
  { wish: "min", title: "Minimise the window", icon: Minus },
  { wish: "max", title: "Maximise or restore the window", icon: Plus },
] as const;

const isLarge = () => window.outerHeight >= screen.availHeight;

/** The usual three at the right, on one piece of glass. */
function WindowKeys() {
  const [large, setLarge] = useState(isLarge);
  useEffect(() => {
    const look = () => setLarge(isLarge());
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, []);
  const [close, min, max] = DOTS;
  return (
    <div className="window-keys" data-window-bar>
      {[min, { ...max, icon: large ? CornersIn : CornersOut }, close].map(
        ({ wish, title, icon: Sign }) => (
          <button
            key={wish}
            type="button"
            tabIndex={-1}
            aria-label={title}
            title={title}
            className={`window-key window-key-${wish}`}
            onClick={() => tellWindow(wish)}
          >
            <Sign size={14} weight="bold" aria-hidden />
          </button>
        ),
      )}
    </div>
  );
}

/** The title bar, drawn on the glass. The window shows its own whenever this one is missing. */
export function WindowBar() {
  const inWindow = inAppWindow();
  useEffect(() => {
    if (!inWindow) return;
    tellWindow("bar");
    return () => tellWindow("nobar");
  }, [inWindow]);
  if (!inWindow) return null;
  return (
    <header className="window-bar" data-window-bar>
      {createPortal(
        <div className="window-dots" data-window-bar>
          {DOTS.map(({ wish, title, icon: Sign }) => (
            <button
              key={wish}
              type="button"
              tabIndex={-1}
              aria-label={title}
              title={title}
              className={`window-dot window-dot-${wish}`}
              onClick={() => tellWindow(wish)}
            >
              <span>
                <Sign size={9} weight="bold" aria-hidden />
              </span>
            </button>
          ))}
        </div>,
        document.body,
      )}
      {createPortal(<WindowKeys />, document.body)}
      <span data-no-translate>Youtube Create {APP_VERSION}</span>
    </header>
  );
}
