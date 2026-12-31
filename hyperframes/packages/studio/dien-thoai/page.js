// The phone's page. It keeps nothing: all it shows comes live from the app on the computer.
const $ = (id) => document.getElementById(id);
const NAMES = { claude: "Claude", codex: "Codex", gemini: "Gemini", deepseek: "DeepSeek" };
const CLOSED = "App trên máy tính đang đóng hoặc đang khóa. Mở app lên là dùng tiếp được.";
let now = {};
let line = null;
let tab = "chat";
let lists = null;

/** Text always goes in as text, never as HTML. */
function make(tag, className, ...inside) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...inside.filter((one) => one !== undefined && one !== null));
  return element;
}

async function call(path, body) {
  const init = body && {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
  const answer = await fetch(path, init).catch(() => null);
  if (!answer) throw new Error("Không nối được tới máy tính.");
  const said = await answer.json().catch(() => ({ error: "Máy tính đang tắt hoặc app chưa mở." }));
  if (!answer.ok)
    throw Object.assign(new Error(said.error ?? "Có trục trặc."), { code: answer.status });
  return said;
}

let noticeTimer;
function notice(text) {
  clearTimeout(noticeTimer);
  $("notice").textContent = text;
  $("notice").hidden = !text;
  if (text) noticeTimer = setTimeout(() => notice(""), 8000);
}

async function act(wish) {
  try {
    await call("/do", wish);
    notice("");
    return true;
  } catch (error) {
    if (error.code === 401) enter();
    else notice(error.message);
    return false;
  }
}

/** The few marks assistants use: bold, code, lists, headings. */
function marked(text) {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/).map((part) => {
    if (/^\*\*.+\*\*$/.test(part)) return make("b", "", part.slice(2, -2));
    if (/^`.+`$/.test(part)) return make("code", "", part.slice(1, -1));
    return part;
  });
}
function formatted(text) {
  const out = [];
  text.split(/```\w*\n?/).forEach((block, at) => {
    if (at % 2) return out.push(make("pre", "", block.trimEnd()));
    for (const part of block.split(/\n{2,}/)) {
      let list = null;
      let lines = [];
      const flush = () => {
        if (lines.length) out.push(make("p", "", ...marked(lines.join("\n"))));
        lines = [];
      };
      for (const row of part.split("\n")) {
        const item = /^\s*(?:[-*•]|\d+\.)\s+(.*)/.exec(row);
        const head = /^#{1,6}\s+(.*)/.exec(row);
        if (item) {
          flush();
          if (!list) out.push((list = make("ul")));
          list.append(make("li", "", ...marked(item[1])));
          continue;
        }
        list = null;
        if (head) {
          flush();
          out.push(make("h3", "", ...marked(head[1])));
        } else if (row.trim()) lines.push(row);
      }
      flush();
    }
  });
  return out;
}

const stepText = ({ by, text, detail }) => [by && `${by}:`, text, detail].filter(Boolean).join(" ");

function steps(all, working) {
  if (working) {
    const rows = all
      .slice(-4)
      .map((step, at, few) => make("li", at === few.length - 1 ? "now" : "", stepText(step)));
    return make("ul", "steps", ...rows);
  }
  const rows = all.map((step) => make("li", "", stepText(step)));
  return make(
    "details",
    "steps",
    make("summary", "", `Đã làm ${all.length} bước`),
    make("ul", "", ...rows),
  );
}

function drawTalk() {
  const talk = $("talk");
  const atEnd = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 80;
  const opened = new Set([...talk.querySelectorAll("details[open]")].map((one) => one.dataset.id));
  const messages = now.messages ?? [];
  const out = [];
  for (let at = 0; at < messages.length; at++) {
    const { id, from, text } = messages[at];
    if (from === "tool") {
      const few = [messages[at]];
      while (messages[at + 1]?.from === "tool") few.push(messages[++at]);
      const group = steps(few, now.running && at === messages.length - 1 && !now.typing);
      group.dataset.id = id;
      if (opened.has(String(id))) group.open = true;
      out.push(group);
    } else if (from === "agent") out.push(make("div", "agent", ...formatted(text)));
    else out.push(make("p", from, text));
  }
  if (now.typing) out.push(make("div", "agent", ...formatted(now.typing)));
  if (!out.length) out.push(make("p", "note", "Chưa có gì ở đây. Nhắn một câu để bắt đầu."));
  talk.replaceChildren(...out);
  if (atEnd) talk.scrollTop = talk.scrollHeight;
}

function drawHead() {
  const { app, film, place, running, job, work } = now;
  $("title").textContent = place === "film" && film ? film : "Ý tưởng";
  const minutes = work ? Math.floor((Date.now() - work.since) / 60_000) : 0;
  const elsewhere =
    job && !running ? (job.film && job.mode === "film" ? `phim ${job.film}` : "trang Ý tưởng") : "";
  const words = running
    ? `${NAMES[work?.provider] ?? "Trợ lý"} đang làm${minutes ? `, được ${minutes} phút` : "…"}`
    : elsewhere
      ? `Trợ lý đang làm ở ${elsewhere}`
      : app
        ? "Trợ lý đang rảnh"
        : CLOSED;
  $("state").textContent = words;
  $("state").classList.toggle("busy", Boolean(running || elsewhere));
  $("stop").hidden = !running;
}

function drawExports() {
  const said = {
    complete: "xuất xong ✓",
    failed: "xuất bị lỗi",
    cancelled: "đã hủy xuất",
    unknown: "không theo dõi được nữa",
  };
  const rows = (now.exports ?? []).slice(-3).map(({ film, progress, status }) => {
    const going = status === "rendering";
    const row = make(
      "p",
      "",
      `${film}: ${going ? `đang xuất ${progress}%` : (said[status] ?? status)}`,
    );
    if (going) row.append(Object.assign(make("progress"), { max: 100, value: progress }));
    return row;
  });
  $("exports").replaceChildren(...rows);
}

const clock = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const day = (time) =>
  new Date(time).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

function fill(id, items, draw, none) {
  $(id).replaceChildren(
    ...(items.length
      ? items.map((item) => make("li", "", draw(item)))
      : [make("li", "none", none)]),
  );
}
function choice(title, about, current, onClick) {
  const button = make("button", "", make("b", "", title), make("small", "", about));
  button.type = "button";
  if (current) button.setAttribute("aria-current", "true");
  button.addEventListener("click", onClick);
  return button;
}

function drawLists() {
  const { film, seconds, chat, place } = now;
  $("watch").hidden = !(film && seconds > 0);
  $("time").max = Math.max(1, seconds ?? 1);
  $("new-chat").hidden = !film;
  $("chats-title").hidden = !film;
  if (!lists) return;
  const go = (wish) => async () => (await act(wish)) && show("chat");
  if (film)
    fill(
      "chats",
      lists.chats,
      ({ id, title, updated }) =>
        choice(
          title || "Chưa có tên",
          day(updated),
          place === "film" && id === chat,
          go({ act: "chat", id }),
        ),
      "Chưa có đoạn chat nào.",
    );
  else $("chats").replaceChildren();
  fill(
    "films",
    lists.films,
    ({ name, changed }) =>
      choice(name, `Sửa lúc ${day(changed)}`, name === film, go({ act: "film", name })),
    "Chưa có phim nào.",
  );
  fill(
    "ideas",
    lists.ideas,
    ({ id, title, updated, film: became }) =>
      choice(
        title || "Chưa có tên",
        [day(updated), became].filter(Boolean).join(" · "),
        place === "idea" && id === chat,
        go({ act: "idea", id }),
      ),
    "Chưa có ý tưởng nào.",
  );
  fill(
    "videos",
    lists.videos,
    ({ file, bytes, made, drive, away }) =>
      choice(
        file,
        `${day(made)} · ${Math.round(bytes / 1e6)} MB${drive ? " · Drive" : ""}`,
        false,
        () => {
          if (away) return void window.open(drive, "_blank", "noopener");
          const player = $("player");
          player.hidden = false;
          player.src = `/video/${encodeURIComponent(file)}`;
          player.scrollIntoView({ block: "nearest" });
          void player.play().catch(() => {});
        },
      ),
    "Chưa có video nào.",
  );
}

async function loadLists() {
  if (!now.app) return;
  try {
    lists = await call("/lists");
    drawLists();
  } catch (error) {
    notice(error.message);
  }
}

function show(next) {
  tab = next;
  for (const button of document.querySelectorAll("nav button")) {
    const chosen = button.dataset.tab === tab;
    if (chosen) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
    $(`tab-${button.dataset.tab}`).hidden = !chosen;
  }
  if (tab === "chat") $("talk").scrollTop = $("talk").scrollHeight;
  else {
    $("player").pause();
    void loadLists();
  }
}

function hear(news) {
  const { chat, film, app } = now;
  now = { ...now, ...news };
  if (news.app === false) now = { app: false, job: now.job, exports: now.exports };
  drawHead();
  if ("messages" in news || "typing" in news || "running" in news || "app" in news) drawTalk();
  if (now.chat !== chat) $("talk").scrollTop = $("talk").scrollHeight;
  if ("exports" in news) drawExports();
  if ("waiting" in news || "app" in news)
    $("waiting").replaceChildren(
      ...(now.waiting ?? []).map((text) => make("li", "", `Chờ gửi: ${text}`)),
    );
  if (now.film !== film) {
    $("frame").hidden = true;
    $("time").value = 0;
    $("time-said").textContent = "0:00";
  }
  if ((now.film !== film || now.chat !== chat || now.app !== app) && tab !== "chat")
    void loadLists();
  else if ("seconds" in news) drawLists();
}

function door(text, canPair = false) {
  $("app").hidden = true;
  $("door").hidden = false;
  $("door-said").textContent = text;
  $("door-pair").hidden = !canPair;
}

/** Read by hand instead of with EventSource, which can only GET: Cloudflare holds that back. */
async function listen() {
  line?.abort();
  const mine = new AbortController();
  line = mine;
  let quiet;
  // The computer says something every 20 seconds, so a longer silence is a dead line.
  const alive = () => {
    clearTimeout(quiet);
    quiet = setTimeout(() => mine.abort(), 50_000);
  };
  try {
    alive();
    const answer = await fetch("/live", { method: "POST", signal: mine.signal });
    if (!answer.ok) throw new Error("refused");
    const reader = answer.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done || line !== mine) break;
      alive();
      const parts = (buffer + value).split("\n\n");
      buffer = parts.pop();
      for (const part of parts) {
        if (!part.startsWith("data: ")) continue;
        $("door").hidden = true;
        const first = $("app").hidden;
        $("app").hidden = false;
        hear(JSON.parse(part.slice(6)));
        if (first) $("talk").scrollTop = $("talk").scrollHeight;
      }
    }
  } catch {
    // Said below, whatever ended it.
  }
  clearTimeout(quiet);
  if (line !== mine) return;
  mine.abort();
  $("state").textContent = "Mất kết nối, đang nối lại…";
  setTimeout(() => line === mine && enter(), 3000);
}

async function enter() {
  line?.abort();
  try {
    await call("/me");
    void listen();
  } catch (error) {
    if (error.code !== 401) {
      door(`${error.message} Đang thử lại…`);
      setTimeout(enter, 5000);
    } else if (location.hash.length > 1) door("Bấm nút dưới để ghép điện thoại này với app.", true);
    else
      door(
        "Điện thoại này chưa được ghép. Trên app, bấm Điều khiển từ xa, rồi Ghép điện thoại và quét mã.",
      );
  }
}

$("door-pair").addEventListener("click", async () => {
  try {
    await call("/pair", { code: location.hash.slice(1) });
    history.replaceState(null, "", "/");
    await enter();
  } catch (error) {
    door(error.message);
  }
});
addEventListener("hashchange", enter);
$("composer").addEventListener("submit", async (event) => {
  event.preventDefault();
  const draft = $("draft");
  const text = draft.value.trim();
  if (!text) return;
  const button = event.target.querySelector("button");
  button.disabled = true;
  if (await act({ act: "say", text })) {
    draft.value = "";
    grow();
    $("talk").scrollTop = $("talk").scrollHeight;
  }
  button.disabled = false;
});
function grow() {
  $("draft").style.height = "auto";
  $("draft").style.height = `${$("draft").scrollHeight + 2}px`;
}
$("draft").addEventListener("input", grow);
$("stop").addEventListener("click", () => act({ act: "stop" }));
$("new-idea").addEventListener(
  "click",
  async () => (await act({ act: "newIdea" })) && show("chat"),
);
$("new-chat").addEventListener(
  "click",
  async () => (await act({ act: "newChat" })) && show("chat"),
);
$("new-film").addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = $("film-name").value.trim();
  if (title && (await act({ act: "newFilm", title }))) {
    $("film-name").value = "";
    show("chat");
  }
});
$("time").addEventListener("input", () => ($("time-said").textContent = clock($("time").value)));
$("snap").addEventListener("click", async () => {
  const button = $("snap");
  button.disabled = true;
  button.textContent = "Đang chụp…";
  const query = new URLSearchParams({ film: now.film, t: $("time").value });
  const answer = await fetch(`/frame?${query}`).catch(() => null);
  if (answer?.ok) {
    const picture = $("frame");
    URL.revokeObjectURL(picture.src);
    picture.src = URL.createObjectURL(await answer.blob());
    picture.hidden = false;
  } else notice("Chưa chụp được khung này, thử lại nhé.");
  button.disabled = false;
  button.textContent = "Xem khung này";
});
for (const button of document.querySelectorAll("nav button"))
  button.addEventListener("click", () => show(button.dataset.tab));
// A phone puts sleeping pages to rest; on waking, start from what is true now.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !$("app").hidden) void enter();
});
setInterval(() => now.running && drawHead(), 30_000);
door("Đang nối tới máy tính…");
void enter();
