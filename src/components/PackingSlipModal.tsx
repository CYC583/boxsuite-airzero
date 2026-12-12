"use client";

import React, { useRef } from "react";
import { CheckCircle2, Code2, Printer, X } from "lucide-react";
import { Order, PackedCarton } from "@/engine/types";
import { verifyCartonGeometry } from "@/engine/geometryVerifier";
import { Locale } from "@/i18n/translations";
import { formatDims, formatWeight, useMarket } from "@/lib/market";
import { useDialogFocus } from "@/lib/dialog";

interface PackingSlipModalProps {
  open: boolean;
  onClose: () => void;
  order: Order;
  carton: PackedCarton | undefined;
  locale: Locale;
}

export function PackingSlipModal({
  open,
  onClose,
  order,
  carton,
  locale,
}: PackingSlipModalProps) {
  const market = useMarket();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(open && Boolean(carton), onClose, dialogRef);
  if (!open || !carton) return null;
  const isZh = locale === "zh-TW";
  const isEu = market === "eu";
  const geo = verifyCartonGeometry(carton);

  const handleDownloadSolutionJson = () => {
    const solution = {
      schema: "BoxSuite-3D-Solution/v1.0",
      generatedAt: new Date().toISOString(),
      orderId: order.orderId,
      container: {
        boxId: carton.boxSpec.id,
        name: carton.boxSpec.name,
        boardGrade: carton.boxSpec.boardGrade,
        effectiveInnerDimsIn: carton.effectiveInnerDims,
        outerDimsIn: carton.outerDims,
        billedOuterDimsIn: carton.carrier.billedOuterDims,
        wasMultiDepthCut: carton.wasCutDown,
      },
      emptySpace: {
        emptySpaceRatio: carton.voidFill.emptySpaceRatio,
        withinFiftyPctCap: carton.voidFill.ppwrCompliant,
        ldpeVoidFillKg: carton.voidFill.ldpeMassKg,
      },
      geometryVerification: geo,
      placements: carton.placements,
    };

    const blob = new Blob([JSON.stringify(solution, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `boxsuite-solution-${order.orderId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isZh ? "打包單" : "Packing slip"}
    >
      <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-hairline bg-sheet shadow-xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-hairline px-6 py-4 no-print">
          <div>
            <h2 className="text-base font-bold text-ink">
              {isZh
                ? "打包指引卡（列印／PDF）"
                : "Packing Slip (Print / PDF)"}
            </h2>
            <p className="text-xs text-slate">
              {isZh
                ? "專為倉庫人員設計的標準裝箱順序卡，並附可重算的 3D 裝箱 JSON。"
                : "Station-ready packing instructions + a 3D packing JSON you can re-check."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-steel hover:bg-stone hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Printable Packing Slip Content */}
        <div className="space-y-5 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
            <div>
              <div className="font-mono text-xs text-steel uppercase">
                BOXSUITE PACKING INSTRUCTION SLIP
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-ink">
                {order.orderId}
              </div>
            </div>
            <div className="text-right">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-mono text-xs font-semibold ${
                  carton.voidFill.ppwrCompliant
                    ? "border-sage-border bg-sage-soft text-sage"
                    : "border-coral-border bg-coral-soft text-coral"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {carton.voidFill.ppwrCompliant
                  ? "≤50% EMPTY SPACE"
                  : ">50% EMPTY SPACE"}
              </span>
              <div className="mt-1 font-mono text-xs text-slate">
                {isZh ? "空箱率" : "Empty Space"}:{" "}
                {(carton.voidFill.emptySpaceRatio * 100).toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Box Selection Summary */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-hairline bg-stone p-4 font-mono text-xs sm:grid-cols-4">
            <div>
              <div className="text-xs text-steel uppercase">
                {isZh ? "指定紙箱" : "Box SKU"}
              </div>
              <div className="mt-0.5 font-bold text-ink">
                {carton.boxSpec.id}
              </div>
            </div>
            <div>
              <div className="text-xs text-steel uppercase">
                {isZh ? "有效內徑" : "Inner Size"}
              </div>
              <div className="mt-0.5 font-semibold text-ink">
                {formatDims(carton.effectiveInnerDims, market)}
              </div>
            </div>
            <div>
              <div className="text-xs text-steel uppercase">
                {isEu ? (isZh ? "總重" : "Gross weight") : isZh ? "總重／計費重" : "Gross / Billed"}
              </div>
              <div className="mt-0.5 font-semibold text-ink">
                {isEu ? (
                  formatWeight(carton.grossWeightLb, market)
                ) : (
                  <>
                    {carton.grossWeightLb.toFixed(1)} / {carton.carrier.billableWeightLb} lb
                  </>
                )}
              </div>
            </div>
            <div>
              <div className="text-xs text-steel uppercase">
                {isZh ? "紙箱強度" : "Board / BCT"}
              </div>
              <div className="mt-0.5 font-semibold text-ink">
                {carton.boxSpec.boardGrade} (
                {isEu
                  ? `${Math.round(carton.board.safeStackLoadLb * 0.45359237)} kg`
                  : `${carton.board.safeStackLoadLb.toFixed(0)} lb`}
                )
              </div>
            </div>
          </div>

          {/* Step-by-Step Placement Table */}
          <div>
            <h3 className="mb-2 text-xs font-semibold text-ink uppercase">
              {isZh ? "裝箱擺放順序表" : "Step-by-Step Packing Sequence"}
            </h3>
            <div className="overflow-hidden rounded-xl border border-hairline">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-hairline bg-stone text-xs text-steel">
                    <th className="px-3.5 py-2.5">#</th>
                    <th className="px-3.5 py-2.5">SKU</th>
                    <th className="px-3.5 py-2.5">
                      {isEu ? (isZh ? "尺寸" : "Size") : isZh ? "尺寸 (吋)" : "Size (in)"}
                    </th>
                    <th className="px-3.5 py-2.5">
                      {isZh ? `座標 (X,Y,Z${isEu ? ", cm" : ", 吋"})` : `Pos (X,Y,Z${isEu ? ", cm" : ", in"})`}
                    </th>
                    <th className="px-3.5 py-2.5">
                      {isZh ? "擺放方式" : "Placement"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {carton.placements.map((p) => (
                    <tr key={`${p.sku}-${p.stepOrder}`}>
                      <td className="px-3.5 py-2.5 font-bold text-cobalt">
                        {p.stepOrder}
                      </td>
                      <td className="px-3.5 py-2.5 font-semibold text-ink">
                        {p.sku}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate">
                        {formatDims({ l: p.origLIn, w: p.origWIn, h: p.origHIn }, market)}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate">
                        {isEu
                          ? `(${(p.x * 2.54).toFixed(1)}, ${(p.y * 2.54).toFixed(1)}, ${(p.z * 2.54).toFixed(1)})`
                          : `(${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`}
                      </td>
                      <td className="px-3.5 py-2.5 text-ink">
                        {p.rotationDeg > 0
                          ? `${p.rotationDeg}° Diagonal`
                          : p.stackedOnIndex === -1
                            ? isZh
                              ? "置於箱底"
                              : "Box Floor"
                            : isZh
                              ? `疊於 #${p.stackedOnIndex + 1} 上方`
                              : `Stack on #${p.stackedOnIndex + 1}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Geometry Verification Stamp */}
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-2.5 font-mono text-xs ${
              geo.valid ? "border-sage-border bg-sage-soft text-sage" : "border-coral-border bg-coral-soft text-coral"
            }`}
          >
            <span>
              {geo.valid
                ? isZh
                  ? `幾何驗證器通過：0 重疊 · 0 越界 · ${geo.flexiblePackaging ? "紙袋不適用支撐檢查" : "每件底面支撐 ≥60%"}`
                  : `Geometry Verifier Passed: 0 overlaps · 0 out of bounds · ${geo.flexiblePackaging ? "support n/a (flexible mailer)" : "every item ≥60% base support"}`
                : isZh
                  ? `幾何驗證器發現問題：${geo.overlapErrors.length} 重疊 · ${geo.outOfBoundsErrors.length} 越界 · ${geo.supportErrors.length} 支撐不足`
                  : `Geometry Verifier found issues: ${geo.overlapErrors.length} overlaps · ${geo.outOfBoundsErrors.length} out of bounds · ${geo.supportErrors.length} under-supported`}
            </span>
            <span>{geo.valid ? "PASS" : "CHECK"}</span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-hairline bg-stone px-6 py-4 no-print">
          <button
            type="button"
            onClick={handleDownloadSolutionJson}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-hairline bg-sheet px-4 text-xs font-medium text-ink shadow-xs hover:border-hairline-strong"
          >
            <Code2 className="h-3.5 w-3.5 text-cobalt" />
            <span>
              {isZh ? "下載驗證用 Solution .JSON" : "Export Solution .JSON"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-ink px-5 text-xs font-semibold text-white shadow-sm hover:bg-ink/90"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{isZh ? "列印／存成 PDF" : "Print / Save PDF"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
