"use client";

import { useShowMoney } from "@/lib/market";
import { usePrefersReducedMotion } from "@/lib/motion";

import React, { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { Cpu, Play, Zap } from "lucide-react";
import { Order, PackingOptions } from "@/engine/types";
import { runSolverArena, SolverArenaResult } from "@/engine/solverArena";

interface SolverArenaCardProps {
  orders: Order[];
  targetK: number;
  options: PackingOptions;
  isZh: boolean;
}

export function SolverArenaCard({
  orders,
  targetK,
  options,
  isZh,
}: SolverArenaCardProps) {
  const showMoney = useShowMoney();
  const reducedMotion = usePrefersReducedMotion();
  const [visibleSteps, setVisibleSteps] = useState(Number.MAX_SAFE_INTEGER);
  const [isReplaying, setIsReplaying] = useState(false);
  const [arena, setArena] = useState<SolverArenaResult | null>(null);
  // The comparison packs a few hundred orders on the main thread (about a second, several on a
  // slow machine). It sits far down Step 2, so it only runs once its place scrolls near the screen
  // The placeholder only exists once orders are loaded, so it is tracked as state: the observer
  // attaches when the element appears, not only on the first render
  const [placeholderEl, setPlaceholderEl] = useState<HTMLDivElement | null>(null);
  const [nearScreen, setNearScreen] = useState(false);
  useEffect(() => {
    const el = placeholderEl;
    if (nearScreen || !el) return;
    if (!("IntersectionObserver" in window)) {
      setNearScreen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNearScreen(true);
      },
      { rootMargin: "300px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [nearScreen, placeholderEl]);

  // Run non-blocking via macrotask scheduling so switching K or opening Step 2 never blocks first paint
  useEffect(() => {
    if (!nearScreen) return;
    if (orders.length === 0) {
      setArena(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const res = runSolverArena({ orders, targetK, options });
      if (!cancelled) setArena(res);
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [orders, targetK, options, nearScreen]);

  useEffect(() => {
    if (!arena || !isReplaying) return;
    // Less motion requested: show the finished search at once instead of stepping through it
    if (reducedMotion) {
      setVisibleSteps(arena.trace.length);
      setIsReplaying(false);
      return;
    }
    setVisibleSteps(1);
    const interval = setInterval(() => {
      setVisibleSteps((prev) => {
        if (prev >= arena.trace.length) {
          setIsReplaying(false);
          clearInterval(interval);
          return arena.trace.length;
        }
        return prev + 1;
      });
    }, 300);
    return () => clearInterval(interval);
  }, [arena, isReplaying, reducedMotion]);

  if (!arena) {
    if (orders.length === 0) return null;
    return (
      <div
        ref={setPlaceholderEl}
        data-testid="solver-arena-placeholder"
        aria-busy="true"
        className="studio-card flex h-40 items-center justify-center text-xs text-slate"
      >
        {isZh ? "正在比較三種選箱方法…" : "Comparing three ways to pick sizes…"}
      </div>
    );
  }

  const displayedTrace = arena.trace.slice(0, visibleSteps);
  const latestPoint = displayedTrace[displayedTrace.length - 1];
  const vsRule = arena.searchVsMostUsedPct;
  const moveLabel = (move: "add" | "swap") =>
    move === "add" ? (isZh ? "加入" : "add") : isZh ? "交換" : "swap";

  return (
    <div className="studio-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-6 py-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cobalt-soft text-cobalt">
            <Cpu className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-ink">
                {isZh
                  ? "為什麼要搜尋：和兩個簡單選法比"
                  : "Why search: BoxSuite vs. two simple ways to pick sizes"}
              </h3>
              <span
                className="rounded-full border border-hairline bg-stone px-2 py-0.5 font-mono text-xs text-slate"
                title={
                  isZh
                    ? "加權成本＝紙板與塑膠重量（加權）＋空箱率超過 50% 的罰分＋（美國模式）運費與包材費用。只算這批訂單；10,000 筆訂單的包材重量比較見「計算方法」。"
                    : "Weighted cost = board and plastic mass (weighted) + a penalty for orders over 50% empty + (US mode) shipping and packaging $. On these orders only; the packaging-mass comparison on 10,000 orders is under How We Calculate."
                }
              >
                {vsRule < 0
                  ? isZh
                    ? `加權成本比「最常用尺寸」低 ${Math.abs(vsRule)}%（這批訂單）`
                    : `weighted cost ${Math.abs(vsRule)}% below most-used sizes (these orders)`
                  : isZh
                    ? "這批訂單上與「最常用尺寸」相同"
                    : "same as most-used sizes on this slice"}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate">
              {isZh
                ? `目前資料集中的 ${arena.ordersEvaluated} 筆訂單、同一批候選尺寸、同一個目標函數。BoxSuite 用的就是 App 選箱的同一個搜尋：逐一加入最省的尺寸，再做交換直到無法更好；4 款以內還會試過所有組合。`
                : `${arena.ordersEvaluated} orders from the current dataset, the same candidate sizes and the same objective. BoxSuite runs the same search the app uses: add the size that saves most, then swap until no swap helps; with 4 sizes or fewer it also tries every combination.`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsReplaying(true)}
          disabled={isReplaying}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-ink px-3.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-ink/90 disabled:opacity-60"
        >
          <Play className="h-3.5 w-3.5" />
          <span>
            {isReplaying ? (isZh ? "重播中..." : "Replaying...") : isZh ? "重播搜尋過程" : "Replay the search"}
          </span>
        </button>
      </div>

      <div className="grid gap-6 p-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-slate">
            <span>
              {showMoney
                ? isZh
                  ? "每筆訂單平均目標成本（運費＋紙板與塑膠＋超過 50% 空箱懲罰，越低越好）"
                  : "Mean search cost per order (shipping + board and plastic + over-50%-empty penalty; lower is better)"
                : isZh
                  ? "每筆訂單平均目標成本（紙板與塑膠重量＋超過 50% 空箱懲罰，越低越好）"
                  : "Mean search cost per order (board and plastic mass + over-50%-empty penalty; lower is better)"}
            </span>
            {latestPoint && (
              <span className="rounded-md bg-stone px-2 py-0.5 text-ink tabular-nums">
                {isZh ? "步驟" : "Step"} {latestPoint.step}/{arena.trace.length} · {moveLabel(latestPoint.move)} ·{" "}
                {latestPoint.searchAvgCost.toFixed(2)}
              </span>
            )}
          </div>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={displayedTrace}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="step" tick={{ fontSize: 12, fill: "#64748B" }} tickLine={false} />
                <YAxis
                  domain={["auto", "auto"]}
                  tick={{ fontSize: 12, fill: "#64748B" }}
                  tickLine={false}
                  width={42}
                />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", fontSize: 11 }} />
                {/* Legend text stays in the text ink (series colours are too light to read as text) */}
                <Legend
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={(value) => <span style={{ color: "#334155" }}>{value}</span>}
                />
                <Line
                  type="monotone"
                  dataKey="evenlySpacedAvgCost"
                  name={isZh ? "等距挑選" : "Evenly spaced"}
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  dot={false}
                  strokeWidth={1.5}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="mostUsedAvgCost"
                  name={isZh ? "最常用尺寸" : "Most-used sizes"}
                  stroke="#D97706"
                  strokeDasharray="3 3"
                  dot={false}
                  strokeWidth={1.75}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="searchAvgCost"
                  name={isZh ? "BoxSuite 搜尋" : "BoxSuite search"}
                  stroke="#2563EB"
                  dot={{ r: 2.5 }}
                  strokeWidth={2.5}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="divide-y divide-hairline lg:col-span-5">
          {arena.competitors.map((c) => {
            const isOurs = c.id === "boxsuite_search";
            const name =
              isZh
                ? { evenly_spaced: "等距挑選尺寸", most_used: "最常用尺寸", boxsuite_search: "BoxSuite 搜尋" }[c.id]
                : c.name;
            const reference =
              isZh
                ? {
                    evenly_spaced: "每隔 n 個候選尺寸取一個（天真做法）",
                    most_used: "多數訂單最合身的尺寸（簡單規則）",
                    boxsuite_search: "依 3D 裝箱成本：逐一加入＋交換",
                  }[c.id]
                : c.reference;
            // The first row is the number the chart draws, so card and line agree
            const rows: Array<[string, string]> = [
              [isZh ? "搜尋成本／單" : "Search cost per order", c.avgObjective.toFixed(2)],
              ...(showMoney
                ? [[isZh ? "實付（運費＋包材）／單" : "Paid per order (shipping + packaging)", `$${c.avgCostUsd.toFixed(2)}`] as [string, string]]
                : []),
              [isZh ? "空箱率 ≤50% 的訂單" : "Orders ≤50% empty", `${c.ppwrCompliancePct}%`],
              [isZh ? "平均空箱率" : "Average empty space", `${c.avgEmptySpacePct}%`],
              [isZh ? "紙板" : "Board", `${c.totalBoardKg} kg`],
            ];
            return (
              <div
                key={c.id}
                className={`py-3.5 pl-3 first:pt-0 last:pb-0 ${isOurs ? "border-l-2 border-l-cobalt" : "border-l-2 border-l-transparent"}`}
              >
                <div className="flex items-center gap-2">
                  {isOurs ? <Cpu className="h-4 w-4 shrink-0 text-cobalt" /> : <Zap className="h-3.5 w-3.5 shrink-0 text-steel" />}
                  <div>
                    <div className="text-xs font-bold text-ink">{name}</div>
                    <div className="text-xs text-slate">{reference}</div>
                  </div>
                </div>
                <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-xs">
                  {rows.map(([k, v], i) => (
                    <React.Fragment key={k}>
                      <dt className="text-slate">{k}</dt>
                      <dd
                        className={`text-right font-mono tabular-nums ${
                          i === 0 ? (isOurs ? "font-bold text-cobalt" : "font-bold text-ink") : "text-ink"
                        }`}
                      >
                        {v}
                      </dd>
                    </React.Fragment>
                  ))}
                </dl>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
