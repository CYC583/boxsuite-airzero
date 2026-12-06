"use client";

import { useShowMoney } from "@/lib/market";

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
import { Cpu, Play, Trophy, Zap } from "lucide-react";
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
  const [raceRunId, setRaceRunId] = useState(1);
  const [visibleIter, setVisibleIter] = useState(64);
  const [isRacing, setIsRacing] = useState(false);
  const [arena, setArena] = useState<SolverArenaResult | null>(null);

  // Run non-blocking via macrotask scheduling so switching K or opening Step 2 never blocks first paint
  useEffect(() => {
    if (orders.length === 0) {
      setArena(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const res = runSolverArena({
        orders,
        targetK,
        options,
        seed: 20261221 + (raceRunId - 1) * 17,
        iterations: 64,
      });
      if (!cancelled) setArena(res);
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [orders, targetK, options, raceRunId]);

  useEffect(() => {
    if (!arena || !isRacing) return;
    setVisibleIter(2);
    const interval = setInterval(() => {
      setVisibleIter((prev) => {
        if (prev >= arena.convergenceTrace.length) {
          setIsRacing(false);
          clearInterval(interval);
          return arena.convergenceTrace.length;
        }
        return prev + 2;
      });
    }, 35);
    return () => clearInterval(interval);
  }, [arena, isRacing]);

  if (!arena) return null;

  const displayedTrace = arena.convergenceTrace.slice(0, visibleIter);
  const latestPoint = displayedTrace[displayedTrace.length - 1];
  const greedyComp = arena.competitors[0];
  const saComp = arena.competitors[2];
  const savePer1kOrders = Math.max(
    0,
    Math.round((greedyComp.avgCostUsd - saComp.avgCostUsd) * 1000)
  );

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
                  ? "演算法比較：三種裝箱方法跑同一批訂單"
                  : "Solver Comparison: three packing methods on the same orders"}
              </h3>
              {showMoney && (
              <span className="rounded-full border border-sage-border bg-sage-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-sage">
                {isZh
                  ? `比等距挑選每千單少 $${savePer1kOrders.toLocaleString()} 成本（平均，-${Math.max(0, arena.saVsGreedySavingsPct)}%）`
                  : `vs. evenly spaced sizes: $${savePer1kOrders.toLocaleString()} less cost per 1k orders (mean, -${Math.max(0, arena.saVsGreedySavingsPct)}%)`}
              </span>
              )}
              <span className="rounded-full border border-hairline bg-stone px-2 py-0.5 font-mono text-[10px] text-slate">
                {showMoney
                  ? isZh
                    ? `${arena.ordersEvaluated} 單即時對照（含大型超重附加費）`
                    : `${arena.ordersEvaluated}-order live race slice (incl. AHS surcharges)`
                  : isZh
                    ? `${arena.ordersEvaluated} 單即時對照（依材料與 50% 上限）`
                    : `${arena.ordersEvaluated}-order live race slice (materials + 50% cap)`}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate">
              {isZh
                ? `用同一批 ${arena.ordersEvaluated} 筆訂單（目前資料集）與固定種子 #${arena.seed}，比較「等距挑選尺寸」、「體積分位數選箱」兩個簡單基準與 BoxSuite 模擬退火。`
                : `Same ${arena.ordersEvaluated} orders from the current dataset (seed #${arena.seed}): evenly spaced sizes vs. volume-quantile sizing (two simple baselines) vs. BoxSuite simulated annealing.`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setRaceRunId((r) => r + 1);
            setIsRacing(true);
          }}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-ink px-3.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-ink/90"
        >
          <Play className="h-3.5 w-3.5" />
          <span>
            {isRacing
              ? isZh
                ? "退火收斂中..."
                : "Converging..."
              : isZh
                ? "重跑即時競速"
                : "Replay Live Race"}
          </span>
        </button>
      </div>

      <div className="grid gap-6 p-6 lg:grid-cols-12">
        {/* Live Convergence Line Chart */}
        <div className="lg:col-span-7">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate">
            <span>
              {showMoney
                ? isZh
                  ? "複合目標函數 J(B) 收斂曲線（運費＋空箱率超過 50% 懲罰＋紙板，越低越好）"
                  : "Composite Objective J(B) Convergence (cost + >50% empty-space penalty + board)"
                : isZh
                  ? "目標函數 J(B) 收斂曲線（紙板＋塑膠重量＋空箱率超過 50% 懲罰，越低越好）"
                  : "Objective J(B) Convergence (board + plastic mass + >50% empty-space penalty)"}
            </span>
            {latestPoint && (
              <span className="rounded-md bg-stone px-2 py-0.5 text-ink tabular-nums">
                Iter {latestPoint.iter}/64 · T={latestPoint.temperature.toFixed(2)} · Best J=
                {latestPoint.saBestAvgCost.toFixed(2)}
              </span>
            )}
          </div>
          <div className="h-[230px] w-full rounded-xl border border-hairline bg-canvas/50 p-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={displayedTrace}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="iter"
                  tick={{ fontSize: 10, fill: "#64748B" }}
                  tickLine={false}
                />
                <YAxis
                  domain={["auto", "auto"]}
                  tick={{ fontSize: 10, fill: "#64748B" }}
                  tickLine={false}
                  width={42}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid #E2E8F0",
                    fontSize: 11,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="greedyAvgCost"
                  name="Evenly spaced"
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  dot={false}
                  strokeWidth={1.5}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="volQuantileAvgCost"
                  name="Volume-quantile"
                  stroke="#D97706"
                  strokeDasharray="3 3"
                  dot={false}
                  strokeWidth={1.75}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="saBestAvgCost"
                  name="BoxSuite SA (Best)"
                  stroke="#2563EB"
                  dot={false}
                  strokeWidth={2.5}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3-Way Head-to-Head Leaderboard */}
        <div className="flex flex-col justify-between gap-3 lg:col-span-5">
          {arena.competitors.map((c) => {
            const isChamp = c.id === "boxsuite_sa";
            return (
              <div
                key={c.id}
                className={`rounded-xl border p-3.5 transition-all ${
                  isChamp
                    ? "border-cobalt-border bg-cobalt-soft/50 shadow-xs"
                    : "border-hairline bg-sheet"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isChamp ? (
                      <Trophy className="h-4 w-4 text-cobalt" />
                    ) : (
                      <Zap className="h-3.5 w-3.5 text-steel" />
                    )}
                    <div>
                      <div className="text-xs font-bold text-ink">{c.name}</div>
                      <div className="text-[10px] text-steel">{c.reference}</div>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div
                      className={`text-sm font-bold tabular-nums ${
                        isChamp ? "text-cobalt" : "text-ink"
                      }`}
                    >
                      {showMoney ? `$${c.avgCostUsd.toFixed(2)}/${isZh ? "單" : "ord"}` : "—"}
                    </div>
                    <div className="text-[10px] text-steel tabular-nums">
                      {c.elapsedMs}ms · {c.ordersPerSec.toLocaleString()} ord/s
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-hairline/70 pt-2 font-mono text-[10px]">
                  <div>
                    <span className="text-steel">≤50% empty </span>
                    <span className="font-semibold text-sage">
                      {c.ppwrCompliancePct}%
                    </span>
                  </div>
                  <div>
                    <span className="text-steel">{isZh ? "空箱 " : "Air "}</span>
                    <span className="font-semibold text-ink">
                      {c.avgEmptySpacePct}%
                    </span>
                  </div>
                  <div>
                    <span className="text-steel">{isZh ? "紙板 " : "Board "}</span>
                    <span className="font-semibold text-ink">
                      {c.totalBoardKg}kg
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
