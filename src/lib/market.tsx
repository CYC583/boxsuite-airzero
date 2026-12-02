"use client";

import { createContext, useContext } from "react";

/**
 * Which shipping market the user is looking at. The cost model is US-only (UPS/FedEx/USPS
 * rates), so in "eu" mode every dollar figure is hidden and the waste figures — which do not
 * depend on the carrier — are what an EU shop should read.
 */
export type Market = "us" | "eu";

export const MarketContext = createContext<Market>("us");

/** True when dollar amounts from the US rate model should be shown */
export function useShowMoney(): boolean {
  return useContext(MarketContext) === "us";
}

/** The market selected in Step 2 */
export function useMarket(): Market {
  return useContext(MarketContext);
}

const trimNum = (n: number, digits = 2) => {
  const f = 10 ** digits;
  return String(Math.round(n * f) / f);
};

/**
 * Format a size given in inches (the engine's unit) for the market: whole millimetres in the
 * EU ("305×254×203 mm"), inches in the US ('12×10×8"').
 */
export function formatDims(
  d: { l: number; w: number; h: number },
  market: Market
): string {
  if (market === "eu") {
    const mm = (v: number) => Math.round(v * 25.4);
    return `${mm(d.l)}×${mm(d.w)}×${mm(d.h)} mm`;
  }
  return `${trimNum(d.l)}×${trimNum(d.w)}×${trimNum(d.h)}"`;
}

/** Format a weight given in pounds: kg in the EU, lb in the US */
export function formatWeight(lb: number, market: Market): string {
  return market === "eu" ? `${trimNum(lb * 0.45359237)} kg` : `${trimNum(lb)} lb`;
}
