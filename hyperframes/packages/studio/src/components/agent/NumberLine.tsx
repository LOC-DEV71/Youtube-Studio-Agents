import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export interface LinePoint {
  /** Under the line, such as "28/12". */
  at: string;
  value: number;
}
interface Props {
  /** What the values are, such as "Lượt xem". */
  name: string;
  points: LinePoint[];
  unit?: string;
  /** Places on the line worth a dot, by their index. */
  marks?: number[];
}

const HEIGHT = 220;
const TOP = 14;
const BOTTOM = 26;
const LEFT = 48;
const RIGHT = 14;
const show = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 1 });

/** A round number just above the largest, so the lines behind the chart are easy to read. */
export function roundTop(largest: number): number {
  if (largest <= 4) return 4;
  const size = 10 ** Math.floor(Math.log10(largest));
  return ([1, 1.2, 1.6, 2, 3, 4, 6, 8, 10].find((step) => step * size >= largest) ?? 10) * size;
}

/** One line over time, read with the pointer, the arrow keys or as a table. */
export function NumberLine({ name, points, unit = "", marks = [] }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const top = roundTop(Math.max(0, ...points.map(({ value }) => value)));
  const last = points.length - 1;
  const x = (n: number) => LEFT + (last > 0 ? (n / last) * (width - LEFT - RIGHT) : 0);
  const y = (value: number) => TOP + (1 - value / top) * (HEIGHT - TOP - BOTTOM);
  const line = points.map(({ value }, n) => `${n ? "L" : "M"}${x(n)},${y(value)}`).join("");
  const labels = Math.max(2, Math.min(points.length, Math.floor(width / 130)));
  const shown = new Set(
    Array.from({ length: labels }, (_, n) => Math.round((n * last) / (labels - 1))),
  );

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const from = event.clientX - event.currentTarget.getBoundingClientRect().left - LEFT;
    const near = Math.round((from / (width - LEFT - RIGHT)) * last);
    setOver(Math.max(0, Math.min(last, near)));
  };
  const step = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    setOver((now) => Math.max(0, Math.min(last, (now ?? (by > 0 ? -1 : last + 1)) + by)));
  };
  const read = over === null ? undefined : points[over];
  return (
    <div className="flex flex-col gap-2">
      <div
        ref={box}
        role="group"
        tabIndex={0}
        aria-label={`Biểu đồ ${name}. Dùng phím mũi tên trái, phải để đọc từng điểm.`}
        className="relative touch-pan-y"
        onPointerMove={point}
        onPointerLeave={() => setOver(null)}
        onKeyDown={step}
        onBlur={() => setOver(null)}
      >
        <svg width="100%" height={HEIGHT} aria-hidden className="block">
          {width > 0 && (
            <>
              {[0, top / 2, top].map((value) => (
                <g key={value}>
                  <line
                    x1={LEFT}
                    x2={width - RIGHT}
                    y1={y(value)}
                    y2={y(value)}
                    stroke="var(--color-border-strong)"
                  />
                  <text
                    x={LEFT - 8}
                    y={y(value) + 4}
                    textAnchor="end"
                    fontSize={12}
                    fill="var(--color-text-2)"
                  >
                    {show(value)}
                    {unit}
                  </text>
                </g>
              ))}
              {[...shown].map((n) => (
                <text
                  key={n}
                  x={x(n)}
                  y={HEIGHT - 6}
                  textAnchor={n === 0 ? "start" : n === last ? "end" : "middle"}
                  fontSize={12}
                  fill="var(--color-text-2)"
                >
                  {points[n]?.at}
                </text>
              ))}
              <path
                d={`${line}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`}
                fill="var(--color-accent-ink)"
                opacity={0.12}
              />
              <path
                d={line}
                fill="none"
                stroke="var(--color-accent-ink)"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {marks.map((n) => (
                <circle
                  key={n}
                  cx={x(n)}
                  cy={y(points[n].value)}
                  r={5}
                  fill="var(--color-danger-ink)"
                  stroke="var(--color-bg-0)"
                  strokeWidth={2}
                />
              ))}
              {over !== null && read && (
                <>
                  <line
                    x1={x(over)}
                    x2={x(over)}
                    y1={TOP}
                    y2={HEIGHT - BOTTOM}
                    stroke="var(--color-text-2)"
                  />
                  <circle
                    cx={x(over)}
                    cy={y(read.value)}
                    r={5}
                    fill="var(--color-accent-ink)"
                    stroke="var(--color-bg-0)"
                    strokeWidth={2}
                  />
                </>
              )}
            </>
          )}
        </svg>
        {over !== null && read && (
          <p
            role="status"
            className="pointer-events-none absolute top-0 rounded-md bg-raised px-2.5 py-1.5 text-step-12 whitespace-nowrap text-text-2 shadow-popover"
            style={over > last / 2 ? { right: width - x(over) + 10 } : { left: x(over) + 10 }}
          >
            <strong className="text-text-0">
              {show(read.value)}
              {unit}
            </strong>{" "}
            · {read.at}
          </p>
        )}
      </div>
      <details className="text-step-12 text-text-2">
        <summary className="cursor-pointer">Xem dạng bảng</summary>
        <div className="mt-2 max-h-56 overflow-y-auto">
          <table className="w-full text-left tabular-nums">
            <tbody>
              {points.map(({ at, value }, n) => (
                <tr key={n}>
                  <th className="py-1 pr-4 font-normal">{at}</th>
                  <td className="py-1 text-text-0">
                    {show(value)}
                    {unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
