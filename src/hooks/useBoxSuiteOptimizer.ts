"use client";

import { useEffect, useRef, useState } from "react";
import { optimizeBoxSuite, SuiteOptimizationOutput } from "@/engine/suiteOptimizer";
import { BoxSpec, Order, PackingOptions } from "@/engine/types";

export type DatasetMode = "olist-3k-multi" | "olist-10k" | "custom";

/** Compact Olist tuple: [sku, category, lIn, wIn, hIn, weightLb] */
type CompactOrder = {
  id: string;
  items: Array<[string, string, number, number, number, number]>;
};

type OptimizeParams = Parameters<typeof optimizeBoxSuite>[0];

/**
 * Loads the selected order dataset and keeps a box-suite optimization in sync with the
 * current settings, in a Web Worker when available (main-thread fallback otherwise).
 * Load and optimization failures are surfaced through `dataError` / `optError`;
 * nothing silently swaps in demo data.
 */
export function useBoxSuiteOptimizer(params: {
  datasetMode: DatasetMode;
  isZh: boolean;
  targetK: number;
  options: PackingOptions;
  customBaseline: BoxSpec[];
  annualVolume: number;
}) {
  const { datasetMode, isZh, targetK, options, customBaseline, annualVolume } = params;

  const [orders, setOrders] = useState<Order[]>([]);
  const [optOutput, setOptOutput] = useState<SuiteOptimizationOutput | null>(null);
  const [isOptimizing, setIsOptimizing] = useState<boolean>(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [optError, setOptError] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef<number>(0);
  // Latest optimization request, read by the worker's async error handler
  const optParamsRef = useRef<OptimizeParams | null>(null);

  // 1. Dataset loading
  useEffect(() => {
    if (datasetMode === "custom") return;
    let cancelled = false;
    setIsOptimizing(true);
    setDataError(null);
    const url =
      datasetMode === "olist-10k" ? "/data/olist-10k-mixed.json" : "/data/olist-3k-multi.json";

    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<CompactOrder[]>;
      })
      .then((raw) => {
        if (cancelled) return;
        setOrders(
          raw.map((o) => ({
            orderId: o.id,
            items: o.items.map(([sku, category, lIn, wIn, hIn, weightLb]) => ({
              sku,
              category,
              lIn,
              wIn,
              hIn,
              weightLb,
            })),
          }))
        );
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(`Order dataset ${url} failed to load:`, err);
        setOrders([]);
        setOptOutput(null);
        setIsOptimizing(false);
        setDataError(
          isZh
            ? "真實訂單資料載入失敗，請檢查網路後重新整理頁面。"
            : "Could not load the real order dataset. Check your connection and reload the page."
        );
      });

    return () => {
      cancelled = true;
    };
    // isZh only affects the error wording; do not refetch on language switch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetMode]);

  // 2. Optimization (debounced 60 ms so slider drags do not flood the worker)
  useEffect(() => {
    if (orders.length === 0) return;

    setIsOptimizing(true);
    const reqId = ++reqIdRef.current;
    const request: OptimizeParams = {
      orders,
      targetK,
      options,
      customBaselineSuite: customBaseline,
      annualizedOrders: annualVolume,
      computeFullPareto: true,
      // Like-for-like: the stock boxes get the same mailers and diagonal placement, so the
      // comparison isolates the box sizes (the published headline uses the same baseline).
      baselineMode: "same-features",
    };
    optParamsRef.current = request;

    const runOnMainThread = (p: OptimizeParams) => {
      try {
        setOptOutput(optimizeBoxSuite(p));
        setOptError(null);
      } catch (err) {
        console.error("Optimization failed:", err);
        setOptError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsOptimizing(false);
      }
    };

    const timer = setTimeout(() => {
      try {
        if (!workerRef.current && typeof Worker !== "undefined") {
          workerRef.current = new Worker(
            new URL("../engine/workers/optimizer.worker.ts", import.meta.url)
          );
          workerRef.current.onmessage = (e) => {
            const msg = e.data;
            if (msg.requestId !== reqIdRef.current) return;
            if (msg.type === "RESULT" && msg.output) {
              setOptOutput(msg.output);
              setOptError(null);
            } else if (msg.type === "ERROR") {
              console.error("Optimizer worker error:", msg.error);
              setOptError(msg.error ?? "Optimization failed");
            }
            setIsOptimizing(false);
          };
          workerRef.current.onerror = (ev) => {
            console.warn("Optimizer worker crashed; running on main thread.", ev);
            workerRef.current?.terminate();
            workerRef.current = null;
            if (optParamsRef.current) runOnMainThread(optParamsRef.current);
          };
        }

        if (workerRef.current) {
          workerRef.current.postMessage({ type: "OPTIMIZE", requestId: reqId, ...request });
        } else {
          runOnMainThread(request);
        }
      } catch (err) {
        console.warn("Could not start optimizer worker; running on main thread.", err);
        runOnMainThread(request);
      }
    }, 60);

    return () => clearTimeout(timer);
  }, [orders, targetK, options, annualVolume, customBaseline]);

  // 3. Release the worker on unmount
  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  return { orders, setOrders, optOutput, isOptimizing, dataError, setDataError, optError };
}
