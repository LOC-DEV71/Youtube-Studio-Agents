/** The interface alone, in a browser: every answer below is made up, and nothing leaves the page. */
(() => {
  const KEPT = "demo-language";
  const chosen = localStorage.getItem(KEPT);
  const vietnamese = (chosen ?? navigator.language.slice(0, 2)) === "vi";
  // A small screen has no room for the open menu.
  if (innerWidth < 720)
    localStorage.setItem("studio-folded-pages", localStorage.getItem("studio-folded-pages") ?? "1");
  window.DEMO_LANG = vietnamese ? "vi" : "en";
  /** One text in the chosen language. */
  const t = (en, vi) => (vietnamese ? vi : en);
  const DAY = 864e5;
  const now = Date.now();
  const iso = (days) => new Date(now + days * DAY).toLocaleDateString("sv-SE");
  const REPO = "https://github.com/LOC-DEV71/Youtube-Studio-Agents";
  const FULL = t(
    "This works in the full app. The demo only shows the interface.",
    "Phần này chạy trong app thật. Bản dùng thử chỉ có giao diện.",
  );

  // ---- made-up studio ----
  const films = [
    { name: "stone-age-day", changed: now - 2 * 36e5 },
    { name: "antikythera-mechanism", changed: now - 1.2 * DAY },
    { name: "lost-lighthouse-keepers", changed: now - 6 * DAY, onDrive: true },
  ];
  const videos = [
    {
      file: "antikythera-mechanism.mp4",
      bytes: 412e6,
      made: now - DAY,
      film: "antikythera-mechanism",
    },
    {
      file: "lost-lighthouse-keepers.mp4",
      bytes: 655e6,
      made: now - 6 * DAY,
      film: "lost-lighthouse-keepers",
      drive: REPO,
      away: true,
    },
  ];
  const says = (from, text, id) => ({ id, from, text });
  const chat = (id, about, title, days, answer, film) => ({
    id,
    about,
    title,
    film,
    updated: now - days * DAY,
    sessions: {},
    messages: [says("you", title, 1), says("agent", answer, 2)],
  });
  const chats = [
    chat(
      "00000000-0000-4000-8000-000000000001",
      "idea",
      t("Why did three lighthouse keepers vanish?", "Vì sao ba người gác hải đăng biến mất?"),
      6,
      t(
        "**The Flannan Isles, December 1900.** Three keepers disappear and the lamp is out.\n\n1. **Evidence:** the logbook, a missing oilskin, storm damage high on the cliff.\n2. **Hypotheses:** a freak wave, an accident at the crane, an argument.\n3. **Conclusion:** the wave fits best, but nobody saw it.\n\nShall I write the 5-minute script?",
        "**Quần đảo Flannan, tháng 12 năm 1900.** Ba người gác đèn biến mất, ngọn đèn đã tắt.\n\n1. **Bằng chứng:** sổ trực, một áo mưa bị bỏ lại, dấu bão đánh cao trên vách đá.\n2. **Giả thuyết:** sóng lớn bất ngờ, tai nạn ở cần cẩu, một cuộc cãi vã.\n3. **Kết luận:** sóng lớn hợp lý nhất, nhưng không ai tận mắt thấy.\n\nMình viết kịch bản 5 phút luôn nhé?",
      ),
      "lost-lighthouse-keepers",
    ),
    chat(
      "00000000-0000-4000-8000-000000000002",
      "idea",
      t("A day in the Stone Age, paper-cut style", "Một ngày thời tiền sử, kiểu cắt giấy"),
      1,
      t(
        "A 2-minute film in four scenes: dawn at the cave, the hunt, the fire, the night sky. Warm paper colours, one narrator, quiet ambience.",
        "Phim 2 phút, bốn cảnh: bình minh ở hang, đi săn, nhóm lửa, trời đêm. Màu giấy ấm, một giọng kể, tiếng nền nhẹ.",
      ),
      "stone-age-day",
    ),
  ];
  const channels = [
    {
      id: "UC1",
      title: "Mystery Files",
      subscribers: 12400,
      videos: 23,
      views: 184500,
      viewsBefore: 120000,
      hours: 6124,
    },
    {
      id: "UC2",
      title: "Paper Histories",
      subscribers: 3150,
      videos: 11,
      views: 41200,
      viewsBefore: 45800,
      hours: 1310,
    },
  ];
  const period = (views, hours, percent, subscribers) => ({
    views,
    hoursWatched: hours,
    averageSecondsWatched: 247,
    averagePercentWatched: percent,
    subscribers,
    likes: 0,
    comments: 0,
    shares: 0,
  });
  const titles = {
    UC1: [
      "The Keepers Who Vanished",
      "A 2,000-Year-Old Computer",
      "The Ship That Came Back Empty",
      "Nine Hikers, One Torn Tent",
    ],
    UC2: ["A Day in the Stone Age", "How Rome Built a Road", "The First Map of the World"],
  };
  const video = (channel, n) => ({
    id: `demo${channel}000${n}`.padEnd(11, "0"),
    title: titles[channel][n],
    published: iso(-9 - n * 8),
    seconds: 560 + n * 47,
    visibility: "public",
    viewsNow: Math.round((channel === "UC1" ? 64200 : 15800) / (n + 1)),
    likesNow: Math.round(2900 / (n + 1)),
    inPeriod: period(20000, 900, 48.2 - n * 3.4, 60),
    thumbnail: { timesShown: 52000, clickedPercent: 7.1 - n * 0.8 },
  });
  const channelNumbers = (id, days) => {
    const card = channels.find((one) => one.id === id) ?? channels[0];
    const share = days / 28;
    return {
      channel: card.title,
      subscribers: card.subscribers,
      videos: card.videos,
      period: `${iso(-days - 2)} to ${iso(-3)}`,
      total: period(
        Math.round(card.views * share),
        Math.round(card.hours * share),
        41.8,
        Math.round(640 * share),
      ),
      periodBefore: period(
        Math.round(card.viewsBefore * share),
        Math.round(card.hours * share * 0.86),
        39.1,
        Math.round(505 * share),
      ),
      videosNow: titles[card.id].map((_, n) => video(card.id, n)),
      daily: Array.from({ length: days }, (_, n) => ({
        day: iso(n - days - 2),
        views: Math.round(
          (card.views / 28) * (0.7 + (0.6 * n) / days + 0.35 * Math.sin(n * 0.9) ** 2),
        ),
      })),
    };
  };
  const videoNumbers = (id) => {
    const found = Object.keys(titles)
      .flatMap((of) => titles[of].map((_, n) => video(of, n)))
      .find((one) => one.id === id);
    const stay = (n) =>
      Math.round(n < 3 ? 100 - n * 9 : n < 12 ? 76 - n * 1.6 : 47 - (n - 12) * 1.8);
    return {
      ...found,
      channel: "",
      sincePublished: period(found.viewsNow, 2140, 48.2, 410),
      stillWatching: Array.from({ length: 21 }, (_, n) => ({
        second: Math.round((n * found.seconds) / 20),
        percent: stay(n),
      })),
      biggestLosses: [
        {
          fromSecond: Math.round((11 * found.seconds) / 20),
          toSecond: Math.round((12 * found.seconds) / 20),
          lostPercent: 11,
        },
      ],
      cameFrom: [
        { from: "RELATED_VIDEO", views: 31400 },
        { from: "YT_SEARCH", views: 14800 },
        { from: "SUBSCRIBER", views: 9200 },
      ],
      countries: [
        { country: "US", views: 28100 },
        { country: "GB", views: 9400 },
        { country: "DE", views: 5200 },
      ],
      thumbnail: { timesShown: 482000, clickedPercent: 7.1 },
    };
  };
  const updates = {
    current: "6d1a32e".padEnd(40, "0"),
    date: iso(-3),
    latest: "a41c9f2".padEnd(40, "0"),
    changes: ["feat: remote control through Cloudflare", "fix: faster previews for long films"],
    version: "1.2",
    checked: now,
    ready: false,
    large: false,
    busy: false,
  };
  let reminders = [
    {
      id: "a",
      title: t("AI plan renews", "Gói AI gia hạn"),
      note: "20 USD",
      due: iso(2),
      repeat: "month",
      before: 3,
    },
    {
      id: "b",
      title: t("Publish the next film", "Đăng phim tiếp theo"),
      note: "",
      due: iso(6),
      repeat: "week",
      before: 1,
    },
    {
      id: "c",
      title: t("Domain name renews", "Gia hạn tên miền"),
      note: "",
      due: iso(41),
      repeat: "year",
      before: 7,
    },
  ];
  const shown = () =>
    reminders
      .map((one) => ({
        ...one,
        first: one.due,
        daysLeft: Math.round((Date.parse(one.due) - Date.parse(iso(0))) / DAY),
      }))
      .map((one) => ({ ...one, now: one.daysLeft <= one.before }))
      .sort((a, b) => a.daysLeft - b.daysLeft);
  const changeReminder = ({ act, id, ...rest }) => {
    const old = reminders.find((one) => one.id === id);
    const others = reminders.filter((one) => one !== old);
    if (act === "save")
      reminders = [...others, { ...old, ...rest, id: id ?? String(Math.random()) }];
    else if (act === "done" && old.repeat !== "none") {
      const next = new Date(`${old.due}T12:00:00`);
      if (old.repeat === "week") next.setDate(next.getDate() + 7);
      else if (old.repeat === "month") next.setMonth(next.getMonth() + 1);
      else next.setFullYear(next.getFullYear() + 1);
      reminders = [...others, { ...old, due: next.toLocaleDateString("sv-SE") }];
    } else reminders = others;
    return shown();
  };

  let notes = [
    {
      id: "n1",
      text: t(
        "Ideas for later\nThe lighthouse nobody could leave\nA city under the lake\nWhy the old map shows an island that is not there",
        "Ý tưởng để dành\nNgọn hải đăng không ai rời được\nThành phố dưới đáy hồ\nVì sao bản đồ cổ có hòn đảo không tồn tại",
      ),
      pinned: true,
      changed: now - 2 * DAY,
    },
    {
      id: "n2",
      text: t(
        "Before publishing\n- Listen once with headphones\n- Check the thumbnail on a phone\n- Add the sources",
        "Trước khi đăng\n- Nghe lại một lần bằng tai nghe\n- Xem ảnh bìa trên điện thoại\n- Ghi nguồn",
      ),
      pinned: false,
      changed: now - DAY / 3,
    },
  ];
  const inOrder = () => notes.sort((a, b) => b.pinned - a.pinned || b.changed - a.changed);
  const changeNote = ({ act, id, text, pinned }) => {
    const old = notes.find((one) => one.id === id);
    const others = notes.filter((one) => one !== old);
    if (act === "remove") {
      notes = others;
      return { notes };
    }
    const next = old
      ? { ...old, ...(act === "pin" ? { pinned: !old.pinned } : { text, changed: Date.now() }) }
      : { id: String(Math.random()), text, pinned: pinned === true, changed: Date.now() };
    notes = [...others, next];
    return { notes: inOrder(), id: next.id };
  };

  /** A drawn stand-in for a thumbnail: a night sky, a moon and hills in the colours of `name`. */
  function picture(name) {
    const seed = [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);
    const hue = (seed * 137) % 360;
    const stars = Array.from(
      { length: 26 },
      (_, n) =>
        `<circle cx="${(seed * (n + 3) * 7) % 320}" cy="${(seed * (n + 5) * 3) % 110}" r="${0.6 + (n % 3) * 0.5}"/>`,
    );
    const hills = (top, light) =>
      `<path d="M0 ${top}Q80 ${top - 36} 150 ${top - 6}T320 ${top - 20}V180H0z" fill="hsl(${hue} 45% ${light}%)"/>`;
    return `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 320 180"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="hsl(${hue + 30} 60% 12%)"/><stop offset="1" stop-color="hsl(${hue} 70% 46%)"/></linearGradient></defs><rect width="320" height="180" fill="url(#a)"/><g fill="#fff" opacity=".8">${stars.join("")}</g><circle cx="${70 + (seed % 180)}" cy="62" r="24" fill="#fff3d0"/>${hills(138, 24)}${hills(160, 12)}</svg>`,
    )}`;
  }

  // ---- a talk with Kaori ----
  const ANSWERS = [
    [
      /dở|unfinished|carry on|chạy tiếp/i,
      ["studio_overview"],
      t(
        "One film is unfinished:\n\n| Film | Where it stands |\n|---|---|\n| **stone-age-day** | Scenes 1 and 2 are built, scenes 3 and 4 are still to do |\n| antikythera-mechanism | Finished and exported yesterday |\n| lost-lighthouse-keepers | Finished, backed up to Drive |\n\nShall I tell its assistant to carry on with scene 3?",
        "Còn một phim đang dở:\n\n| Phim | Tới đâu rồi |\n|---|---|\n| **stone-age-day** | Xong cảnh 1 và 2, còn cảnh 3 và 4 |\n| antikythera-mechanism | Đã xong, xuất hôm qua |\n| lost-lighthouse-keepers | Đã xong, đã lưu lên Drive |\n\nMình bảo trợ lý của phim đó làm tiếp cảnh 3 nhé?",
      ),
    ],
    [
      /phân tích|analy|channel|views|kênh/i,
      ["youtube_numbers"],
      t(
        "**Mystery Files is growing:** 184,500 views in 28 days, up 54%.\n\n- Viewers watch **41.8%** of a film on average.\n- The largest drop comes just after the middle, when a new theory starts.\n- Most viewers arrive from **suggested videos**.\n\n**Next step:** open the second half with the strongest piece of evidence instead of a summary.",
        "**Mystery Files đang lên:** 184.500 lượt xem trong 28 ngày, tăng 54%.\n\n- Trung bình người xem xem được **41,8%** phim.\n- Chỗ mất người nhiều nhất là ngay sau giữa phim, lúc bắt đầu giả thuyết mới.\n- Phần lớn người xem đến từ **video đề xuất**.\n\n**Nên làm tiếp:** mở nửa sau bằng bằng chứng mạnh nhất, đừng tóm tắt lại.",
      ),
    ],
    [
      /hôm nay|today|first/i,
      ["studio_overview", "reminders"],
      t(
        "Three things, in this order:\n\n1. **Finish *stone-age-day*.** Two scenes are left.\n2. **Your AI plan renews in 2 days.**\n3. **Publish the next film** within 6 days. *Antikythera* is ready.",
        "Ba việc, theo thứ tự này:\n\n1. **Làm xong *stone-age-day*.** Còn hai cảnh.\n2. **Gói AI gia hạn sau 2 ngày nữa.**\n3. **Đăng phim tiếp theo** trong 6 ngày tới. *Antikythera* đã sẵn sàng.",
      ),
    ],
    [
      /nhắc|remind/i,
      ["reminders"],
      t(
        "I keep renewals and due dates for you. Open **Reminders** in the sidebar to add one yourself; in the full app you can simply tell me.",
        "Mình giữ giúp bạn các ngày gia hạn và ngày đến hạn. Mở **Nhắc nhở** ở thanh bên để tự thêm; trong app thật bạn chỉ cần nhắn mình.",
      ),
    ],
  ];
  const OTHER = [
    [],
    t(
      "This is a demo, so my answers here are samples. In the full app I read your real films and channels, hand work to each film's assistant, and answer with the AI you choose.\n\nTry: *Are any films unfinished?*",
      "Đây là bản dùng thử nên câu trả lời của mình chỉ là mẫu. Trong app thật, mình đọc phim và kênh thật của bạn, giao việc cho trợ lý từng phim, và trả lời bằng AI bạn chọn.\n\nThử hỏi: *Có phim nào đang làm dở không?*",
    ),
  ];
  const IDEA = [
    [],
    t(
      "Here are five that travel well across languages:\n\n1. **The Antikythera mechanism:** a 2,000-year-old computer\n2. **Flannan Isles:** three keepers, one unlit lamp\n3. **The Mary Celeste:** a ship with nobody aboard\n4. **The Voynich manuscript:** a book nobody can read\n5. **The Wow! signal:** 72 seconds from space\n\nThis is a sample answer. The full app researches the topic and names its sources.",
      "Năm chủ đề nước nào cũng thích xem:\n\n1. **Cỗ máy Antikythera:** chiếc máy tính 2.000 năm tuổi\n2. **Quần đảo Flannan:** ba người gác, một ngọn đèn tắt\n3. **Tàu Mary Celeste:** con tàu không một bóng người\n4. **Bản thảo Voynich:** cuốn sách không ai đọc được\n5. **Tín hiệu Wow!:** 72 giây từ vũ trụ\n\nĐây là câu trả lời mẫu. App thật sẽ tìm hiểu và ghi rõ nguồn.",
    ),
  ];
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  function talk({ mode, prompt = "" }, signal) {
    const asked = prompt.slice(-400);
    const [tools, text] =
      mode === "idea" ? IDEA : (ANSWERS.find(([about]) => about.test(asked))?.slice(1) ?? OTHER);
    const letters = new TextEncoder();
    return new Response(
      new ReadableStream({
        async start(out) {
          const send = (event) =>
            !signal?.aborted && out.enqueue(letters.encode(`${JSON.stringify(event)}\n`));
          await wait(500);
          for (const name of tools) {
            send({ type: "tool", name, detail: "" });
            await wait(700);
          }
          for (const piece of text.match(/[\s\S]{1,9}/g)) {
            send({ type: "typing", text: piece });
            await wait(22);
          }
          send({ type: "text", text });
          send({ type: "done", ok: true });
          if (!signal?.aborted) out.close();
        },
      }),
      { headers: { "Content-Type": "application/x-ndjson" } },
    );
  }

  // ---- the answers of the server ----
  let settings = {
    state: {
      provider: "claude",
      team: true,
      language: window.DEMO_LANG,
      chromeAccount: "",
      soundAccount: "",
      flow: true,
      freesound: true,
      myVoices: [],
    },
    version: 0,
  };
  const models = (...names) => ({
    installed: true,
    signedIn: true,
    models: names.map((label) => ({ value: label.toLowerCase(), label, about: "" })),
  });
  const left = [
    { label: t("5 hours", "5 giờ"), left: 82, resets: now / 1000 + 9000 },
    { label: t("Week", "Tuần"), left: 64, resets: now / 1000 + 3e5 },
  ];
  const summary = ({ messages: _m, sessions: _s, heard: _h, ...rest }) => rest;
  function answer(method, path, query, data) {
    const [place, name] = path.split("/");
    if (method === "GET") {
      if (place === "settings") return settings;
      if (place === "status")
        return {
          claude: models("Opus", "Sonnet", "Haiku"),
          codex: models("GPT"),
          gemini: models("Gemini Pro", "Gemini Flash"),
          deepseek: { ...models("DeepSeek"), signedIn: false },
        };
      if (place === "usage") return name === "deepseek" ? [] : left;
      if (place === "films") return films;
      if (place === "videos") return videos;
      if (place === "reminders") return shown();
      if (place === "notes") return inOrder();
      if (place === "updates") return updates;
      if (place === "job") return { job: null, running: false };
      if (place === "chats" && name) return chats.find(({ id }) => id === name);
      if (place === "chats")
        return chats.filter(({ about }) => about === query.get("about")).map(summary);
      if (place === "youtube" && name === "numbers")
        return query.get("video")
          ? videoNumbers(query.get("video"))
          : channelNumbers(query.get("channel"), Number(query.get("days")) || 28);
      if (place === "youtube" && name === "picture")
        return { picture: picture(query.get("video")) };
      if (place === "youtube") return { hasKey: true, waiting: false, channels };
      if (place === "drive")
        return {
          hasKey: true,
          signedIn: true,
          waiting: false,
          account: "you@example.com",
          used: 412e9,
          limit: 2e12,
        };
    }
    if (place === "settings") return ((settings = data), {});
    if (place === "reminders") return changeReminder(data);
    if (place === "notes") return changeNote(data);
    if (place === "updates") {
      if (data.act === "get") updates.ready = true;
      updates.checked = Date.now();
      return updates;
    }
    if (place === "lock" && name === "state")
      return { enabled: false, face: false, recovery: null, unlocked: true };
    if (place === "remote" && name === "state")
      return { on: false, ready: false, changing: true, linked: false, devices: [] };
    if (place === "chats" && method === "DELETE")
      return (
        chats.splice(
          chats.findIndex(({ id }) => id === name),
          1,
        ),
        { ok: true }
      );
    if (place === "chats" && method === "POST") {
      const at = chats.findIndex(({ id }) => id === data.id);
      const saved = { ...data, updated: Date.now() };
      if (at < 0) chats.unshift(saved);
      else chats[at] = saved;
      return { ok: true };
    }
    return undefined;
  }

  const realFetch = window.fetch.bind(window);
  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  window.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    if (!url.pathname.startsWith("/api/")) return realFetch(input, init);
    if (url.pathname === "/api/projects") return json({ projects: [] });
    if (!url.pathname.startsWith("/api/agent/")) return json({ error: FULL }, 404);
    const path = url.pathname.slice("/api/agent/".length);
    const data = typeof init.body === "string" && init.body ? JSON.parse(init.body) : {};
    if (path === "run") return talk(data, init.signal);
    const said = answer((init.method ?? "GET").toUpperCase(), path, url.searchParams, data);
    return said === undefined ? json({ error: FULL }, 404) : json(said);
  };
  window.EventSource = class extends EventTarget {
    close() {}
  };

  // ---- English over the parts the app has in Vietnamese ----
  const exact = new Map();
  const patterns = [];
  for (const line of window.DEMO_ENGLISH.split("\n")) {
    const at = line.startsWith("#") ? -1 : line.indexOf(" => ");
    if (at < 0) continue;
    const [from, to] = [line.slice(0, at), line.slice(at + 4)];
    if (!from.includes("{}")) exact.set(from, to);
    else
      patterns.push([
        new RegExp(
          `^${from
            .split("{}")
            .map((part) => part.replace(/[.*+?^$()|[\]\\]/g, "\\$&"))
            .join("(.+?)")}$`,
        ),
        to,
      ]);
  }
  const english = (text) => {
    const key = text.replace(/\s+/g, " ").trim();
    let found = exact.get(key);
    for (const [match, to] of found === undefined ? patterns : []) {
      const hit = match.exec(key);
      if (!hit) continue;
      let n = 0;
      found = to.replace(/\{\}/g, () => english(hit[++n]) ?? hit[n]);
      break;
    }
    return found === undefined ? null : text.match(/^\s*/)[0] + found + text.match(/\s*$/)[0];
  };
  const put = (node) => {
    if ((node instanceof Element ? node : node.parentElement)?.closest(".demo-note,.demo-ask"))
      return;
    if (node instanceof Text) {
      const next = !node.parentElement?.closest("textarea,script,style") && english(node.data);
      if (next && next !== node.data) node.data = next;
    } else if (node instanceof Element) {
      for (const name of ["title", "aria-label", "placeholder"]) {
        const next = node.hasAttribute(name) && english(node.getAttribute(name));
        if (next && next !== node.getAttribute(name)) node.setAttribute(name, next);
      }
    }
  };
  const tree = (root) => {
    put(root);
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) put(walk.currentNode);
  };
  if (!vietnamese)
    for (const kind of [Number, Date]) {
      const plain = kind.prototype.toLocaleString;
      kind.prototype.toLocaleString = function (_language, options) {
        return plain.call(this, "en-GB", options);
      };
    }
  const Names = Intl.DisplayNames;
  if (!vietnamese)
    Intl.DisplayNames = function (_language, options) {
      return new Names("en", options);
    };

  document.addEventListener("DOMContentLoaded", () => {
    if (!vietnamese)
      new MutationObserver((records) => {
        for (const { type, target, addedNodes } of records)
          if (type === "childList") addedNodes.forEach(tree);
          else put(target);
      }).observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["title", "aria-label", "placeholder"],
      });
    // There is no film file here, so its tile shows a drawn picture.
    const films = () =>
      document.querySelectorAll('video[src^="/api/"]').forEach((film) => {
        film.poster = picture(film.getAttribute("src"));
        film.removeAttribute("src");
      });
    new MutationObserver(films).observe(document.body, { subtree: true, childList: true });
    const speak = (language) => {
      localStorage.setItem(KEPT, language);
      location.reload();
    };
    const pick = (box) =>
      box
        .querySelectorAll("[data-language]")
        .forEach((one) => (one.onclick = () => speak(one.dataset.language)));
    const note = document.createElement("aside");
    note.className = "demo-note";
    note.dataset.noTranslate = "";
    note.innerHTML = `<span>${t("Live demo, sample data", "Bản dùng thử, dữ liệu mẫu")}</span>
      <div><button data-language="en" aria-pressed="${!vietnamese}" aria-label="English">EN</button><button data-language="vi" aria-pressed="${vietnamese}" aria-label="Tiếng Việt">VI</button></div>
      <a href="${REPO}${t("#install", "/blob/main/README.vi.md")}">${t("Get the full app", "Tải app thật")}</a>`;
    pick(note);
    document.body.append(note);
    if (chosen) return;
    const ask = document.createElement("dialog");
    ask.className = "demo-ask";
    ask.dataset.noTranslate = "";
    ask.innerHTML = `<h1>Youtube Create</h1><p>Choose your language<br>Chọn ngôn ngữ</p>
      <button data-language="en"><b>English</b><small>Try the interface</small></button>
      <button data-language="vi"><b>Tiếng Việt</b><small>Dùng thử giao diện</small></button>`;
    pick(ask);
    ask.addEventListener("cancel", (event) => event.preventDefault());
    document.body.append(ask);
    ask.showModal();
  });
})();
