import {
  BoxSpec,
  Order,
  PackingOptions,
} from "../types";
import { BaselineMode, optimizeBoxSuite, SuiteOptimizationOutput } from "../suiteOptimizer";

export interface WorkerOptimizeRequest {
  type: "OPTIMIZE";
  requestId: number;
  orders: Order[];
  targetK: number;
  options: PackingOptions;
  customBaselineSuite?: BoxSpec[];
  annualizedOrders: number;
  computeFullPareto: boolean;
  baselineMode?: BaselineMode;
}

export interface WorkerOptimizeResponse {
  type: "RESULT" | "ERROR";
  requestId: number;
  output?: SuiteOptimizationOutput;
  elapsedMs?: number;
  error?: string;
}

self.onmessage = (event: MessageEvent<WorkerOptimizeRequest>) => {
  const msg = event.data;
  if (msg.type !== "OPTIMIZE") return;

  const t0 = performance.now();
  try {
    const output = optimizeBoxSuite({
      orders: msg.orders,
      targetK: msg.targetK,
      options: msg.options,
      customBaselineSuite: msg.customBaselineSuite,
      annualizedOrders: msg.annualizedOrders,
      computeFullPareto: msg.computeFullPareto,
      baselineMode: msg.baselineMode,
    });
    const elapsedMs = Math.round(performance.now() - t0);
    const resp: WorkerOptimizeResponse = {
      type: "RESULT",
      requestId: msg.requestId,
      output,
      elapsedMs,
    };
    self.postMessage(resp);
  } catch (err) {
    const resp: WorkerOptimizeResponse = {
      type: "ERROR",
      requestId: msg.requestId,
      error: err instanceof Error ? err.message : "Optimization failed",
    };
    self.postMessage(resp);
  }
};
