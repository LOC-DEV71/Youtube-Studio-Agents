import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowsClockwise, Sparkle } from "@phosphor-icons/react";
import type {
  ChannelNumbers,
  PeriodNumbers,
  VideoNumbers,
  VideoRow,
  YoutubeStatus,
} from "../../../vite.agent.library";
import { Button, Select, cn } from "../ui";
import { agentJson, messageOf, useAgentStore } from "./agentStore";
import { useHelperChat } from "./chatStore";
import { NAV_CHOSEN } from "./navStyle";
import { NumberLine } from "./NumberLine";

const CHOSEN = "analysis-channel";
const SPANS = [
  { value: "7", label: "7 ngày" },
  { value: "28", label: "28 ngày" },
  { value: "90", label: "90 ngày" },
  { value: "365", label: "1 năm" },
];
const SOURCES: Record<string, string> = {
  YT_SEARCH: "Tìm kiếm trên YouTube",
  SUBSCRIBER: "Trang chủ và kênh đăng ký",
  RELATED_VIDEO: "Video đề xuất",
  EXT_URL: "Trang web, app khác",
  YT_CHANNEL: "Trang kênh của bạn",
  YT_OTHER_PAGE: "Trang khác của YouTube",
  SHORTS: "Bảng tin Shorts",
  PLAYLIST: "Danh sách phát",
  NOTIFICATION: "Thông báo",
  NO_LINK_OTHER: "Mở thẳng, không rõ",
  NO_LINK_EMBEDDED: "Trình phát nhúng",
  END_SCREEN: "Màn hình kết thúc",
};
const VISIBLE: Record<string, string> = { private: "Riêng tư", unlisted: "Không công khai" };
const COUNTRY = new Intl.DisplayNames("vi", { type: "region" });

const number = (value: number, digits = 1) =>
  value.toLocaleString("vi-VN", { maximumFractionDigits: digits });
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
const date = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");
const nameOf = (code: string) => {
  try {
    return COUNTRY.of(code) ?? code;
  } catch {
    return code; // YouTube has a few of its own.
  }
};

function Tile({
  name,
  value,
  now,
  before,
}: Record<"name" | "value", string> & Partial<Record<"now" | "before", number>>) {
  const change = now !== undefined && before ? Math.round(((now - before) / before) * 100) : null;
  return (
    <div className="glass flex min-w-0 flex-col gap-1 p-5">
      <p className="text-step-12 text-text-2">{name}</p>
      <p className="truncate text-2xl font-semibold text-text-0">{value}</p>
      <p
        className={cn(
          "text-step-12",
          change !== null && change < 0 ? "text-danger-ink" : "text-text-2",
        )}
      >
        {change === null
          ? "Chưa có kỳ trước để so"
          : `${change < 0 ? "▼" : "▲"} ${number(Math.abs(change))}% so với kỳ trước`}
      </p>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="glass flex min-w-0 flex-col gap-3 p-6">
      <h3 className="text-step-13 font-semibold text-text-0">{title}</h3>
      {children}
    </section>
  );
}

const Wait = ({ children }: { children: ReactNode }) => (
  <p className="text-step-12 text-text-2">{children}</p>
);

/** Few names with a number each, the largest first. */
function Bars({ rows }: { rows: { name: string; value: number }[] }) {
  const all = rows.reduce((sum, { value }) => sum + value, 0);
  if (all === 0) return <Wait>Chưa có số.</Wait>;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map(({ name, value }) => (
        <li key={name} className="flex flex-col gap-1 text-step-12">
          <span className="flex justify-between gap-3">
            <span className="min-w-0 truncate text-text-2">{name}</span>
            <span className="shrink-0 text-text-0 tabular-nums">
              {number(value)} · {Math.round((value / all) * 100)}%
            </span>
          </span>
          <span className="h-2">
            <span
              className="block h-full rounded-r-sm bg-accent-ink"
              style={{ width: `${Math.max(1, (value / all) * 100)}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

function Tiles({ now, before }: { now?: PeriodNumbers; before?: PeriodNumbers }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
      <Tile
        name="Lượt xem"
        value={number(now?.views ?? 0)}
        now={now?.views}
        before={before?.views}
      />
      <Tile
        name="Giờ xem"
        value={number(now?.hoursWatched ?? 0)}
        now={now?.hoursWatched}
        before={before?.hoursWatched}
      />
      <Tile
        name="Xem được trung bình"
        value={`${number(now?.averagePercentWatched ?? 0)}% phim`}
        now={now?.averagePercentWatched}
        before={before?.averagePercentWatched}
      />
      <Tile
        name="Người đăng ký mới"
        value={number(now?.subscribers ?? 0)}
        now={now?.subscribers}
        before={before && before.subscribers > 0 ? before.subscribers : undefined}
      />
    </div>
  );
}

function Picture({ id }: { id: string }) {
  const [picture, setPicture] = useState<string>();
  useEffect(() => {
    let gone = false;
    agentJson<{ picture?: string }>(`youtube/picture?video=${id}`).then(
      (said) => !gone && setPicture(said.picture),
      () => {}, // The title beside it says enough.
    );
    return () => {
      gone = true;
    };
  }, [id]);
  return (
    <span className="block aspect-video w-24 shrink-0 overflow-hidden rounded-sm bg-bg-2">
      {picture && <img src={picture} alt="" className="h-full w-full object-cover" />}
    </span>
  );
}

function Videos({ rows, onOpen }: { rows: VideoRow[]; onOpen: (id: string) => void }) {
  if (rows.length === 0) return <Wait>Kênh này chưa có video nào.</Wait>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-step-12 text-text-2">
        <thead>
          <tr>
            {["Video", "Ngày đăng", "Lượt xem hiện tại", "Xem được", "Bấm thumbnail", "Thích"].map(
              (name, n) => (
                <th key={name} className={cn("pb-2 font-normal", n > 1 && "text-right")}>
                  {name}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-border">
              <td className="py-2 pr-4">
                <button
                  type="button"
                  onClick={() => onOpen(row.id)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-sm text-left hover:underline"
                >
                  <Picture id={row.id} />
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-text-0">{row.title}</span>
                    <span>
                      {clock(row.seconds)}
                      {VISIBLE[row.visibility ?? ""] && ` · ${VISIBLE[row.visibility ?? ""]}`}
                    </span>
                  </span>
                </button>
              </td>
              <td className="py-2">{date(row.published)}</td>
              <td className="py-2 text-right text-text-0">{number(row.viewsNow)}</td>
              <td className="py-2 text-right">
                {row.inPeriod ? `${number(row.inPeriod.averagePercentWatched)}%` : "–"}
              </td>
              <td className="py-2 text-right">
                {row.thumbnail ? `${number(row.thumbnail.clickedPercent)}%` : "–"}
              </td>
              <td className="py-2 text-right">{number(row.likesNow)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OneVideo({ video }: { video: VideoNumbers }) {
  const stays = Array.isArray(video.stillWatching) ? video.stillWatching : [];
  const losses = video.biggestLosses ?? [];
  const near = (second: number) =>
    stays.reduce(
      (best, { second: at }, n) =>
        Math.abs(at - second) < Math.abs(stays[best].second - second) ? n : best,
      0,
    );
  const counted = typeof video.sincePublished === "object" ? video.sincePublished : undefined;
  const picture = typeof video.thumbnail === "object" ? video.thumbnail : undefined;
  return (
    <>
      <section className="glass flex flex-wrap items-center gap-4 p-5">
        <Picture id={video.id} />
        <div className="min-w-0 flex-1">
          <h3 className="text-step-13 font-semibold text-text-0">{video.title}</h3>
          <p className="text-step-12 text-text-2">
            Đăng {date(video.published)} · dài {clock(video.seconds)} · hiện có{" "}
            {number(video.viewsNow)} lượt xem, {number(video.likesNow)} thích
          </p>
        </div>
      </section>
      {counted && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
          {[
            ["Giờ xem", number(counted.hoursWatched)],
            ["Xem được trung bình", `${number(counted.averagePercentWatched)}% phim`],
            ["Dừng lại trung bình ở", clock(counted.averageSecondsWatched)],
            ["Người đăng ký mới", number(counted.subscribers)],
          ].map(([name, value]) => (
            <div key={name} className="glass flex flex-col gap-1 p-5">
              <p className="text-step-12 text-text-2">{name}</p>
              <p className="text-2xl font-semibold text-text-0">{value}</p>
            </div>
          ))}
        </div>
      )}
      <Card title="Người xem ở lại tới đâu">
        {stays.length > 0 ? (
          <>
            <NumberLine
              name="phần trăm người còn xem"
              unit="%"
              points={stays.map(({ second, percent }) => ({ at: clock(second), value: percent }))}
              marks={[...new Set(losses.map(({ toSecond }) => near(toSecond)))]}
            />
            {losses.length > 0 && (
              <p className="text-step-12 text-text-2">
                Chấm đỏ là chỗ nhiều người bỏ xem:{" "}
                {losses
                  .map(
                    ({ fromSecond, toSecond, lostPercent }) =>
                      `${clock(fromSecond)}–${clock(toSecond)} mất ${number(lostPercent)}%`,
                  )
                  .join(", ")}
                .
              </p>
            )}
          </>
        ) : (
          <Wait>
            YouTube chưa có đủ lượt xem để vẽ. Phim mới đăng thường phải chờ 2 đến 3 ngày.
          </Wait>
        )}
      </Card>
      <div className="settings-grid">
        <Card title="Người xem đến từ đâu">
          <Bars
            rows={video.cameFrom.map(({ from, views }) => ({
              name: SOURCES[from] ?? from,
              value: views,
            }))}
          />
        </Card>
        <Card title="Người xem ở nước nào">
          <Bars
            rows={video.countries.map(({ country, views }) => ({
              name: nameOf(country),
              value: views,
            }))}
          />
        </Card>
      </div>
      <Card title="Thumbnail">
        {picture ? (
          <p className="text-step-12 text-text-1">
            Hiện ra {number(picture.timesShown)} lần, được bấm {number(picture.clickedPercent)}%.
          </p>
        ) : (
          <Wait>Chưa có số. YouTube gửi số này sau khi nối kênh 1 đến 2 ngày.</Wait>
        )}
      </Card>
    </>
  );
}

function OneChannel({ told, onOpen }: { told: ChannelNumbers; onOpen: (id: string) => void }) {
  const now = typeof told.total === "object" ? told.total : undefined;
  const before = typeof told.periodBefore === "object" ? told.periodBefore : undefined;
  const [from = "", to = ""] = told.period.split(" to ");
  return (
    <>
      <p className="text-step-12 text-text-2">
        {number(told.subscribers)} người đăng ký · {number(told.videos)} video công khai · tính từ{" "}
        {date(from)} đến {date(to)}, YouTube đếm chậm 3 ngày
      </p>
      <Tiles now={now} before={before} />
      <Card title="Lượt xem mỗi ngày">
        {now?.views ? (
          <NumberLine
            name="lượt xem mỗi ngày"
            points={(told.daily ?? []).map(({ day, views }) => ({ at: date(day), value: views }))}
          />
        ) : (
          <Wait>
            YouTube chưa đếm được lượt nào trong khoảng này. Phim mới đăng thì 2 đến 3 ngày nữa mới
            có biểu đồ, còn lượt xem hiện tại nằm ở bảng dưới.
          </Wait>
        )}
      </Card>
      <Card title="Từng video">
        <Videos rows={told.videosNow} onOpen={onOpen} />
      </Card>
    </>
  );
}

/** How the person's own channels do: one channel at a time, and each of its videos. */
export function AnalysisPage() {
  const { setPage } = useAgentStore.getState();
  const [channels, setChannels] = useState<YoutubeStatus["channels"] | null>(null);
  const [chosen, setChosen] = useState(() => localStorage.getItem(CHOSEN) ?? "");
  const [days, setDays] = useState("28");
  const [video, setVideo] = useState<string | null>(null);
  const [told, setTold] = useState<{ channel?: ChannelNumbers; video?: VideoNumbers }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [again, setAgain] = useState(0);

  useEffect(() => {
    agentJson<YoutubeStatus>("youtube").then(
      (status) => {
        setChannels(status.channels);
        if (status.channels.length === 0) setBusy(false);
      },
      (failure) => {
        setError(messageOf(failure));
        setBusy(false);
      },
    );
  }, []);
  const channel = channels?.find(({ id }) => id === chosen) ?? channels?.[0];
  const id = channel?.id;

  // The numbers before stay, dimmed, until the new ones are here.
  useEffect(() => {
    if (!id) return;
    let left = false;
    setBusy(true);
    setError(null);
    const query = new URLSearchParams(video ? { video } : { channel: id, days });
    agentJson<ChannelNumbers | VideoNumbers>(`youtube/numbers?${query}`)
      .then(
        (said) => {
          if (left) return;
          if ("problem" in said && said.problem) setError(said.problem);
          else
            setTold(video ? { video: said as VideoNumbers } : { channel: said as ChannelNumbers });
        },
        (failure) => !left && setError(messageOf(failure)),
      )
      .finally(() => !left && setBusy(false));
    return () => {
      left = true;
    };
  }, [id, days, video, again]);

  const choose = (next: string) => {
    localStorage.setItem(CHOSEN, next);
    setChosen(next);
    setVideo(null);
  };
  const askKaori = () => {
    const about = told.video
      ? `video "${told.video.title}"`
      : `kênh ${channel?.title} trong ${days} ngày qua`;
    setPage("assistant");
    void useHelperChat
      .getState()
      .ask(
        `Phân tích ${about} giúp mình`,
        told.video
          ? `Call youtube_numbers with video "${told.video.id}".`
          : `Call youtube_numbers with channel "${channel?.title}" and days ${days}.`,
      );
  };

  return (
    <div className="@container h-full overflow-y-auto px-10 py-8">
      <h2 className="mb-6 text-xl font-semibold text-text-0">Channel analysis</h2>
      {channels?.length === 0 && (
        <div className="glass flex flex-col items-start gap-3 p-6">
          <p className="text-step-12 text-text-2">
            No channel is connected yet. Add one in the settings, on the YouTube tab.
          </p>
          <Button variant="primary" onClick={() => setPage("settings")}>
            Open the settings
          </Button>
        </div>
      )}
      {channel && (
        <div className="mb-4 flex flex-wrap items-center gap-3" data-no-translate>
          <div role="group" aria-label="Chọn kênh" className="glass flex flex-wrap gap-1 p-1.5">
            {channels?.map((one) => (
              <button
                key={one.id}
                type="button"
                aria-pressed={one.id === id}
                onClick={() => choose(one.id)}
                className={cn(
                  "cursor-pointer rounded-xl px-4 py-2 text-step-12 text-text-1",
                  one.id === id && NAV_CHOSEN,
                )}
              >
                {one.title}
              </button>
            ))}
          </div>
          {!video && (
            <Select
              label="Khoảng thời gian"
              value={days}
              options={SPANS}
              onCommit={setDays}
              className="w-32"
            />
          )}
          <div className="ml-auto flex gap-2">
            <Button
              icon={<ArrowsClockwise size={16} />}
              onClick={() => setAgain((n) => n + 1)}
              disabled={busy}
            >
              Tải lại
            </Button>
            <Button
              variant="primary"
              icon={<Sparkle size={16} />}
              onClick={askKaori}
              disabled={busy || (!told.channel && !told.video)}
            >
              Nhờ Kaori phân tích
            </Button>
          </div>
        </div>
      )}
      {error && <p className="mb-4 text-step-12 text-danger-ink">{error}</p>}
      <div
        data-no-translate
        aria-busy={busy}
        className={cn("flex flex-col gap-4 transition-opacity", busy && "opacity-60")}
      >
        {busy && !told.channel && !told.video && <Wait>Đang lấy số từ YouTube…</Wait>}
        {video && (
          <Button
            className="self-start"
            icon={<ArrowLeft size={16} />}
            onClick={() => setVideo(null)}
          >
            Về cả kênh
          </Button>
        )}
        {told.video && <OneVideo video={told.video} />}
        {told.channel && <OneChannel told={told.channel} onOpen={setVideo} />}
      </div>
    </div>
  );
}
