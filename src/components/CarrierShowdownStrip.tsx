"use client";

import React, { useMemo } from "react";
import { AlertTriangle, ArrowDownRight } from "lucide-react";
import { CarrierName, PackedCarton } from "@/engine/types";
import { calculateCarrierCharge } from "@/engine/carrierRates";
import { Locale } from "@/i18n/translations";

interface CarrierShowdownStripProps {
  baselineCarton: PackedCarton | undefined;
  optimizedCarton: PackedCarton | undefined;
  locale: Locale;
}

const CARRIERS: CarrierName[] = ["UPS", "FedEx", "USPS"];

export function CarrierShowdownStrip({
  baselineCarton,
  optimizedCarton,
  locale,
}: CarrierShowdownStripProps) {
  const isZh = locale === "zh-TW";

  const rows = useMemo(() => {
    if (!baselineCarton || !optimizedCarton) return [];
    return CARRIERS.map((carrier) => {
      const legacyBase = calculateCarrierCharge({
        carrier,
        regime: "legacy-2024",
        outerDims: baselineCarton.outerDims,
        actualWeightLb: baselineCarton.grossWeightLb,
      });
      const currentBase = calculateCarrierCharge({
        carrier,
        regime: "current-2026-12-21",
        outerDims: baselineCarton.outerDims,
        actualWeightLb: baselineCarton.grossWeightLb,
      });
      const currentOpt = calculateCarrierCharge({
        carrier,
        regime: "current-2026-12-21",
        outerDims: optimizedCarton.outerDims,
        actualWeightLb: optimizedCarton.grossWeightLb,
      });

      const tariffHikeUsd =
        currentBase.totalShippingUsd - legacyBase.totalShippingUsd;
      const boxSuiteSaveUsd =
        currentBase.totalShippingUsd - currentOpt.totalShippingUsd;

      return {
        carrier,
        legacyBase,
        currentBase,
        currentOpt,
        tariffHikeUsd,
        boxSuiteSaveUsd,
      };
    });
  }, [baselineCarton, optimizedCarton]);

  if (rows.length === 0) return null;

  return (
    <div className="studio-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-5 py-3.5">
        <div>
          <h3 className="text-xs font-semibold text-ink">
            {isZh
              ? "物流商運費對照：2024 規則 vs. 2026-12-21 起的規則 vs. BoxSuite 換箱後"
              : "Carrier Rate Comparison: 2024 Rules vs. Rules from 2026-12-21 vs. BoxSuite"}
          </h3>
          <p className="mt-0.5 text-[11px] text-slate">
            {isZh
              ? "同一筆訂單在 UPS、FedEx、USPS 的即時材積重與附加費衝擊對比。"
              : "Live dimensional-weight & surcharge impact for this exact 3D order across all three US carriers."}
          </p>
        </div>
        <span className="rounded-full border border-coral-border bg-coral-soft px-2.5 py-0.5 font-mono text-[10px] font-semibold text-coral">
          2026/12/21 UPS 50 LB AHS + USPS 139 DIM
        </span>
      </div>

      <div className="grid grid-cols-1 divide-y divide-hairline md:grid-cols-3 md:divide-x md:divide-y-0">
        {rows.map((r) => (
          <div key={r.carrier} className="p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-ink">
                {r.carrier} Ground
              </span>
              {r.currentBase.ahsTriggered ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-coral-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-coral">
                  <AlertTriangle className="h-3 w-3" />
                  AHS
                </span>
              ) : (
                <span className="font-mono text-[10px] text-steel">
                  {r.currentBase.billableWeightLb} lb →{" "}
                  <strong className="text-sage">
                    {r.currentOpt.billableWeightLb} lb
                  </strong>
                </span>
              )}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
              <div>
                <div className="text-[10px] text-steel">
                  {isZh ? "2024 舊制" : "2024 Old"}
                </div>
                <div className="mt-0.5 text-slate">
                  ${r.legacyBase.totalShippingUsd.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-steel">
                  {isZh ? "12/21 新制" : "12/21 New"}
                </div>
                <div className="mt-0.5 font-semibold text-coral">
                  ${r.currentBase.totalShippingUsd.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-steel">BoxSuite</div>
                <div className="mt-0.5 font-bold text-sage">
                  ${r.currentOpt.totalShippingUsd.toFixed(2)}
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-hairline pt-2 font-mono text-[11px] tabular-nums">
              <span className="text-coral">
                {isZh ? "漲幅" : "Hike"} +${Math.max(0, r.tariffHikeUsd).toFixed(2)}
              </span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-sage">
                <ArrowDownRight className="h-3.5 w-3.5" />
                {isZh ? "現省" : "Save"} ${Math.max(0, r.boxSuiteSaveUsd).toFixed(2)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
