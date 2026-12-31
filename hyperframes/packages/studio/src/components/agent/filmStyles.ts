/** The looks a film can have, as the person picks them (Vietnamese) and as the assistant is told them (English). */
export interface StyleOption {
  id: string;
  name: string;
  about?: string;
  tell: string;
}

export interface StyleQuestion {
  id: "people" | "mood" | "pace" | "words";
  ask: string;
  options: StyleOption[];
}

export const LOOKS: StyleOption[] = [
  {
    id: "case",
    name: "Hồ sơ vụ án",
    about: "Bảng ghim, dây đỏ, giấy đóng dấu",
    tell: "Case file: a desk or cork board with pinned photos, red string, stamped papers, tape and typewritten labels. The camera moves from one piece of evidence to the next.",
  },
  {
    id: "paper",
    name: "Cắt giấy",
    about: "Người, cảnh cắt từ giấy, dựng lên từng lớp",
    tell: "Paper cut-out: people, places and objects as torn or cut paper with white edges and soft shadows, standing in depth as in a paper theatre (the lam-phim stick-3d skill can place made pictures in a 3D set and fly the camera through). Pieces pop up, slide in and fold away, moving at about 12 steps a second like stop motion.",
  },
  {
    id: "archive",
    name: "Tư liệu thật",
    about: "Ảnh, phim cũ thật, máy quay lướt chậm",
    tell: "Archive documentary: real photographs, footage and documents carry the film, with slow pushes and pans, light grain, and small captions naming place, date and source.",
  },
  {
    id: "map",
    name: "Bản đồ",
    about: "Đường đi chạy trên bản đồ, phóng to thu nhỏ",
    tell: "Map story: a large map or globe is the stage. Routes draw themselves, areas light up, the camera flies between places, and labels and distances appear as they are spoken.",
  },
  {
    id: "flat",
    name: "Hoạt hình phẳng",
    about: "Hình khối đơn giản, nhiều màu, dễ hiểu",
    tell: "Flat vector animation: simple rounded shapes, a small bright palette, smooth motion, one idea in each scene. An original design, not a copy of any known channel.",
  },
  {
    id: "stick",
    name: "Người que",
    about: "Vẽ tay đơn giản, hơi hài",
    tell: "Stick figures: simple hand-drawn characters with thick, slightly wobbly lines and expressive faces, on plain backgrounds. Dry visual jokes, never about victims.",
  },
  {
    id: "stick3d",
    name: "Người que 3D",
    about: "Người vẽ tay trong cảnh 3D, máy quay bay",
    tell: "Stick people in 3D: drawn characters with big expressive faces inside light 3D sets, with real depth, light and shadow, a camera that travels and quick cuts. Use the lam-phim stick-3d skill. Invent original characters and colours, not a copy of any known channel, and never joke about victims.",
  },
  {
    id: "board",
    name: "Bảng trắng",
    about: "Nét vẽ hiện dần theo lời kể",
    tell: "Whiteboard: line drawings and handwriting draw themselves in step with the narration, black ink with one accent colour, building up one large picture.",
  },
  {
    id: "threed",
    name: "Dựng 3D",
    about: "Dựng lại máy bay, tàu, cổ vật bằng Blender",
    tell: '3D reconstruction: the key objects and moments are modelled in Blender with cinematic light, with cutaways and call-out labels. Everything between those shots uses matching graphics. Label them "Reconstruction".',
  },
  {
    id: "cinema",
    name: "Điện ảnh tối",
    about: "Ảnh AI như phim; muốn cảnh động thì cần Flow",
    tell: 'Dark cinematic: moody wide pictures with depth, fog and one light source, animated by layered parallax and slow camera moves, plus AI clips when Google Flow is available. Label AI pictures "Reconstruction".',
  },
  {
    id: "screen",
    name: "Màn hình điều tra",
    about: "Radar, camera an ninh, dữ liệu chạy",
    tell: "Investigation screens: radar, satellite views, security camera frames, file windows and data read-outs, as if seen by an analyst. Values shown must be real ones from the sources.",
  },
  {
    id: "comic",
    name: "Truyện tranh",
    about: "Từng khung tranh, mực đậm, bóng thoại",
    tell: "Motion comic: inked panels with halftone shading that open one after another, with depth inside each panel. Speech balloons hold only words that are on record.",
  },
  {
    id: "type",
    name: "Chữ động",
    about: "Chữ to chạy theo giọng đọc, ít hình",
    tell: "Kinetic type: large words timed to the narration carry the film, with strong contrast, few pictures and one accent colour.",
  },
];

export const QUESTIONS: StyleQuestion[] = [
  {
    id: "people",
    ask: "Có người hiện lên không?",
    options: [
      { id: "none", name: "Không có người", tell: "Show no people." },
      {
        id: "shadow",
        name: "Bóng đen",
        tell: "Show people only as dark silhouettes without faces.",
      },
      {
        id: "drawn",
        name: "Nhân vật theo kiểu phim",
        tell: "Show people as characters drawn in the look of the film, appearing as they are mentioned. Real people stay generic: no invented likeness.",
      },
      {
        id: "photo",
        name: "Ảnh người thật",
        tell: "Show the people of the story in real photographs from the archives, with a name label. Never invent or alter a real person's likeness.",
      },
    ],
  },
  {
    id: "mood",
    ask: "Màu sắc",
    options: [
      {
        id: "dark",
        name: "Tối, bí ẩn",
        tell: "Dark and mysterious: deep blues and blacks, one warm light.",
      },
      { id: "old", name: "Giấy cũ, ấm", tell: "Warm and aged: cream paper, brown ink, faded red." },
      {
        id: "bright",
        name: "Sáng, sạch",
        tell: "Bright and clean: light background, clear colours.",
      },
      { id: "red", name: "Đen trắng + đỏ", tell: "Black and white with red as the only accent." },
    ],
  },
  {
    id: "pace",
    ask: "Nhịp phim",
    options: [
      {
        id: "slow",
        name: "Chậm, hồi hộp",
        tell: "Slow and tense: shots of 5 to 8 seconds, room for silence.",
      },
      { id: "medium", name: "Vừa", tell: "Medium pace: shots of 3 to 5 seconds." },
      {
        id: "fast",
        name: "Nhanh, dồn dập",
        tell: "Fast: something changes on screen every 1.5 to 3 seconds.",
      },
    ],
  },
  {
    id: "words",
    ask: "Chữ trên màn hình",
    options: [
      { id: "all", name: "Phụ đề đầy đủ", tell: "Full captions for the whole narration." },
      {
        id: "key",
        name: "Chỉ chữ quan trọng",
        tell: "Only key words, names, dates and numbers on screen; no full captions.",
      },
      {
        id: "few",
        name: "Rất ít chữ",
        tell: "As little text as possible: place and date labels only.",
      },
    ],
  },
];

/** How the story is told. Each suggests looks and answers that suit it; the person may still pick others. */
export interface Tone extends StyleOption {
  fits: string[];
  suggests: Record<StyleQuestion["id"], string>;
}

export const TONES: Tone[] = [
  {
    id: "deep",
    name: "Nghiêm túc, chuyên sâu",
    about: "Đi từng bằng chứng, có số liệu và nguồn",
    tell: "Serious and in depth, for viewers who know the subject: go through the evidence step by step, show the documents, maps and data themselves with their source on screen, explain how each thing is known and how sure it is, and weigh the hypotheses fairly. No jokes, no hype, restrained motion and music.",
    fits: ["archive", "case", "map", "threed", "screen"],
    suggests: { people: "photo", mood: "dark", pace: "medium", words: "key" },
  },
  {
    id: "tense",
    name: "Kể chuyện hồi hộp",
    about: "Như phim trinh thám, giữ bí mật tới cuối",
    tell: "Suspense: tell it as a mystery, open on the strangest true moment, hold back each answer until it is needed, and use silence. Never more certain or more dramatic than the evidence.",
    fits: ["case", "cinema", "screen", "comic", "archive"],
    suggests: { people: "shadow", mood: "dark", pace: "slow", words: "key" },
  },
  {
    id: "clear",
    name: "Phân tích dễ hiểu",
    about: "Giải thích đơn giản cho người mới",
    tell: "Clear explainer for newcomers: one idea at a time, everyday comparisons, a picture for each step, and a short recap before the conclusion.",
    fits: ["flat", "stick3d", "map", "board", "paper", "threed"],
    suggests: { people: "drawn", mood: "bright", pace: "medium", words: "key" },
  },
  {
    id: "fun",
    name: "Vui, hơi hài",
    about: "Đùa khô khan, nhịp nhanh, thông tin vẫn thật",
    tell: "Light and dry: quick, playful pictures and understated jokes around true facts. Never joke about victims or deaths.",
    fits: ["stick3d", "stick", "paper", "comic", "flat", "type"],
    suggests: { people: "drawn", mood: "bright", pace: "fast", words: "all" },
  },
];

/** The looks that suit a tone come first. */
export function looksFor(tone: string | undefined): (StyleOption & { fits: boolean })[] {
  const fits = TONES.find(({ id }) => id === tone)?.fits ?? [];
  const place = (id: string) => (fits.includes(id) ? fits.indexOf(id) : fits.length);
  return LOOKS.map((look) => ({ ...look, fits: fits.includes(look.id) })).sort(
    (a, b) => place(a.id) - place(b.id),
  );
}

export interface FilmStyle {
  tone?: string;
  /** Empty when left to the assistant. */
  look: string;
  /** An answer left out is the assistant's to choose. */
  answers: Partial<Record<StyleQuestion["id"], string>>;
}

function chosen({ tone, look, answers }: FilmStyle): StyleOption[] {
  return [
    TONES.find(({ id }) => id === tone),
    LOOKS.find(({ id }) => id === look),
    ...QUESTIONS.map(({ id, options }) => options.find((option) => option.id === answers[id])),
  ].filter((option) => option !== undefined);
}

/** False while every choice is still open. */
export const isChosen = (style: FilmStyle | null): style is FilmStyle =>
  style !== null && chosen(style).length > 0;

/** One line for the chat, so the choice can be read back later. */
export const styleLine = (style: FilmStyle): string =>
  `Phong cách: ${chosen(style)
    .map(({ name }) => name)
    .join(" · ")}`;

export const styleNote = (style: FilmStyle): string =>
  `\nThe person chose this style for the film. Write it to phong-cach.md in the film's folder and follow it in every scene:\n${chosen(
    style,
  )
    .map(({ tell }) => `- ${tell}`)
    .join("\n")}\nWhat is not named here is yours to choose, to fit the story.`;
