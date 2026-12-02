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
