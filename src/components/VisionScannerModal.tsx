"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Crosshair,
  Plus,
  RotateCcw,
  Upload,
  Video,
  X,
} from "lucide-react";
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  measureObjectOnA4Plane,
  Point2D,
} from "@/engine/homography";
import { useDialogFocus } from "@/lib/dialog";
import { OrderItem } from "@/engine/types";

interface VisionScannerModalProps {
  open: boolean;
  onClose: () => void;
  onInjectScannedItem: (item: OrderItem) => void;
  isZh: boolean;
}

const VIEW_W = 540;
const VIEW_H = 360;

// Perspective-skewed A4 sheet (297x210mm landscape) in studio desk view
const DEFAULT_A4_CORNERS: [Point2D, Point2D, Point2D, Point2D] = [
  { x: 112, y: 78 },
  { x: 428, y: 84 },
  { x: 492, y: 296 },
  { x: 52, y: 288 },
];

// Realistic product box footprint resting on top of the A4 sheet (~184mm x 118mm)
const DEFAULT_OBJ_CORNERS: [Point2D, Point2D, Point2D, Point2D] = [
  { x: 178, y: 126 },
  { x: 374, y: 130 },
  { x: 404, y: 242 },
  { x: 148, y: 236 },
];

export function VisionScannerModal({
  open,
  onClose,
  onInjectScannedItem,
  isZh,
}: VisionScannerModalProps) {
  const [a4Corners, setA4Corners] =
    useState<[Point2D, Point2D, Point2D, Point2D]>(DEFAULT_A4_CORNERS);
  const [objCorners, setObjCorners] =
    useState<[Point2D, Point2D, Point2D, Point2D]>(DEFAULT_OBJ_CORNERS);
  const [heightCm, setHeightCm] = useState<number>(8.5);
  const [weightLb, setWeightLb] = useState<number>(1.4);
  const [skuName, setSkuName] = useState<string>("CV-SCANNED-ITEM");
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(open, onClose, dialogRef);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [webcamActive, setWebcamActive] = useState<boolean>(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [dragging, setDragging] = useState<{
    group: "a4" | "obj";
    index: number;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
  };

  useEffect(() => {
    if (!open) stopWebcam();
    return () => stopWebcam();
  }, [open]);

  const startWebcam = async () => {
    setWebcamError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setWebcamError(
        isZh
          ? "此瀏覽器環境不支援鏡頭擷取，請使用「上傳實拍照」。"
          : "Webcam unavailable in this browser; use Upload Photo instead."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setWebcamActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch((err) => {
            console.warn("Webcam preview failed to start:", err);
            setWebcamError(
              isZh
                ? "鏡頭畫面無法播放，可改用「上傳實拍照」。"
                : "Camera preview could not start; use Upload Photo."
            );
          });
        }
      });
    } catch {
      setWebcamError(
        isZh
          ? "無法開啟鏡頭（請確認權限），可改用「上傳實拍照」。"
          : "Camera permission denied or no camera found; use Upload Photo."
      );
    }
  };

  const snapWebcamFrame = () => {
    const vid = videoRef.current;
    if (!vid || vid.videoWidth === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    setPhotoUrl(canvas.toDataURL("image/jpeg", 0.9));
    stopWebcam();
  };

  const measurement = useMemo(() => {
    try {
      return measureObjectOnA4Plane(a4Corners, objCorners, true);
    } catch {
      // Degenerate corner layout (e.g. crossed or collinear points while dragging);
      // the readout below tells the user how to fix it.
      return null;
    }
  }, [a4Corners, objCorners]);

  if (!open) return null;

  const toSvgCoords = (e: React.PointerEvent<SVGSVGElement>): Point2D => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.max(8, Math.min(VIEW_W - 8, ((e.clientX - rect.left) / rect.width) * VIEW_W)),
      y: Math.max(8, Math.min(VIEW_H - 8, ((e.clientY - rect.top) / rect.height) * VIEW_H)),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const pt = toSvgCoords(e);
    if (dragging.group === "a4") {
      setA4Corners((prev) => {
        const next = [...prev] as [Point2D, Point2D, Point2D, Point2D];
        next[dragging.index] = pt;
        return next;
      });
    } else {
      setObjCorners((prev) => {
        const next = [...prev] as [Point2D, Point2D, Point2D, Point2D];
        next[dragging.index] = pt;
        return next;
      });
    }
  };

  const handleUploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPhotoUrl(url);
  };

  const handleInject = () => {
    if (!measurement) return;
    const heightIn = Number((heightCm / 2.54).toFixed(2));
    onInjectScannedItem({
      sku: skuName.trim() || "CV-SCANNED-ITEM",
      category: "cv_homography_scanned",
      lIn: Math.max(1, measurement.lengthIn),
      wIn: Math.max(1, measurement.widthIn),
      hIn: Math.max(0.5, heightIn),
      weightLb: Math.max(0.1, weightLb),
    });
    onClose();
  };

  const polyStr = (pts: Point2D[]) => pts.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isZh ? "A4 紙拍照量尺寸" : "A4 photo size scanner"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-hairline bg-sheet shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-hairline px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cobalt-soft text-cobalt">
              <Camera className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-ink">
                {isZh
                  ? "A4 紙拍照量測底面尺寸（實驗功能，單應性透視校正）"
                  : "A4 Photo Footprint Scanner (experimental)"}
              </h2>
              <p className="text-xs text-slate">
                {isZh
                  ? "純線性代數 8×8 高斯消去法解 3×3 透視矩陣 H：以 ISO A4 紙（297×210 mm）為基準面，拖動四角即時量出真實毫米尺寸。"
                  : "Pure TypeScript 8×8 DLT Gaussian Elimination solving projective matrix H from an ISO A4 sheet (297×210 mm) — zero cloud API."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-hairline text-slate hover:bg-stone hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid gap-5 overflow-y-auto p-6 lg:grid-cols-12">
          {/* Left: Interactive Perspective Canvas */}
          <div className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium">
                <span className="inline-flex items-center gap-1 rounded-full border border-cobalt-border bg-cobalt-soft px-2.5 py-0.5 text-cobalt">
                  <Crosshair className="h-3 w-3" />
                  {isZh ? "藍框：A4 基準紙四角" : "Blue: A4 Sheet Corners"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-sage-border bg-sage-soft px-2.5 py-0.5 text-sage">
                  <Crosshair className="h-3 w-3" />
                  {isZh ? "綠框：商品底面四角" : "Green: Product Footprint"}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadPhoto}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => (webcamActive ? stopWebcam() : startWebcam())}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    webcamActive
                      ? "border-coral-border bg-coral-soft text-coral"
                      : "border-hairline bg-sheet text-ink hover:bg-stone"
                  }`}
                >
                  <Video className="h-3 w-3 text-cobalt" />
                  <span>
                    {webcamActive
                      ? isZh
                        ? "關閉鏡頭"
                        : "Stop Cam"
                      : isZh
                        ? "開啟鏡頭"
                        : "Webcam"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-sheet px-2.5 py-1 text-xs font-medium text-ink hover:bg-stone"
                >
                  <Upload className="h-3 w-3 text-cobalt" />
                  <span>{isZh ? "上傳實拍照" : "Upload Photo"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopWebcam();
                    setWebcamError(null);
                    setPhotoUrl(null);
                    setA4Corners(DEFAULT_A4_CORNERS);
                    setObjCorners(DEFAULT_OBJ_CORNERS);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-sheet px-2.5 py-1 text-xs font-medium text-slate hover:bg-stone hover:text-ink"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{isZh ? "重設範例" : "Reset Sample"}</span>
                </button>
              </div>
            </div>

            {webcamError && (
              <div className="rounded-lg border border-coral-border bg-coral-soft px-3 py-1.5 text-xs text-coral">
                {webcamError}
              </div>
            )}

            {webcamActive && (
              <div className="relative overflow-hidden rounded-xl border border-cobalt-border bg-ink">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="h-[240px] w-full object-cover"
                />
                <div className="absolute right-3 bottom-3 left-3 flex items-center justify-between">
                  <span className="rounded-md bg-ink/75 px-2 py-1 font-mono text-xs text-white">
                    {isZh
                      ? "將商品放於 A4 紙上後點擊擷取"
                      : "Place object on A4 sheet & snap frame"}
                  </span>
                  <button
                    type="button"
                    onClick={snapWebcamFrame}
                    className="rounded-lg bg-cobalt px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-cobalt-hover"
                  >
                    {isZh ? "擷取量測畫面" : "Snap Frame"}
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-hairline bg-[#DCE3EC] select-none">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
                className="h-auto w-full touch-none"
                onPointerMove={handlePointerMove}
                onPointerUp={() => setDragging(null)}
                onPointerLeave={() => setDragging(null)}
              >
                {/* Background: Uploaded photo OR realistic studio desk perspective */}
                {photoUrl ? (
                  <image
                    href={photoUrl}
                    x={0}
                    y={0}
                    width={VIEW_W}
                    height={VIEW_H}
                    preserveAspectRatio="xMidYMid slice"
                  />
                ) : (
                  <>
                    <defs>
                      <linearGradient id="deskGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#CBD5E1" />
                        <stop offset="100%" stopColor="#E2E8F0" />
                      </linearGradient>
                    </defs>
                    <rect width={VIEW_W} height={VIEW_H} fill="url(#deskGrad)" />
                    {/* Subtle perspective desk grid */}
                    {[60, 120, 180, 240, 300].map((y) => (
                      <line
                        key={y}
                        x1={0}
                        y1={y}
                        x2={VIEW_W}
                        y2={y}
                        stroke="#94A3B8"
                        strokeOpacity={0.22}
                      />
                    ))}
                    {/* White A4 reference sheet polygon */}
                    <polygon
                      points={polyStr(DEFAULT_A4_CORNERS)}
                      fill="#FFFFFF"
                      fillOpacity={0.96}
                      stroke="#CBD5E1"
                      strokeWidth={1.5}
                    />
                    {/* Simulated physical object sitting on A4 paper */}
                    <polygon
                      points={polyStr(DEFAULT_OBJ_CORNERS)}
                      fill="#1E293B"
                      fillOpacity={0.86}
                    />
                    <text
                      x={270}
                      y={188}
                      textAnchor="middle"
                      fill="#F8FAFC"
                      fontSize={11}
                      fontFamily="monospace"
                    >
                      SAMPLE PRODUCT BOX
                    </text>
                  </>
                )}

                {/* Draggable A4 Calibration Quad (Blue) */}
                <polygon
                  points={polyStr(a4Corners)}
                  fill="#2563EB"
                  fillOpacity={0.08}
                  stroke="#2563EB"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                />

                {/* Draggable Object Footprint Quad (Emerald) */}
                <polygon
                  points={polyStr(objCorners)}
                  fill="#059669"
                  fillOpacity={0.18}
                  stroke="#059669"
                  strokeWidth={2.2}
                />

                {/* A4 Corner Handles */}
                {a4Corners.map((pt, idx) => (
                  <g
                    key={`a4-${idx}`}
                    className="cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDragging({ group: "a4", index: idx });
                    }}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={10}
                      fill="#2563EB"
                      fillOpacity={0.22}
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={5.5}
                      fill="#FFFFFF"
                      stroke="#2563EB"
                      strokeWidth={2.5}
                    />
                  </g>
                ))}

                {/* Object Corner Handles */}
                {objCorners.map((pt, idx) => (
                  <g
                    key={`obj-${idx}`}
                    className="cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDragging({ group: "obj", index: idx });
                    }}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={10}
                      fill="#059669"
                      fillOpacity={0.22}
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={5.5}
                      fill="#FFFFFF"
                      stroke="#059669"
                      strokeWidth={2.5}
                    />
                  </g>
                ))}
              </svg>
            </div>
          </div>

          {/* Right: Orthographic Unwarped Preview + Matrix Inspector + Inject */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-5">
            {/* Rectified Top-Down Plan View */}
            <div className="rounded-xl border border-hairline bg-canvas p-3.5">
              <div className="mb-2 flex items-center justify-between font-mono text-xs text-slate">
                <span>
                  {isZh
                    ? "透視攤平正交俯視圖（1:1 mm 校正）"
                    : "Rectified Orthographic Plan (1:1 mm)"}
                </span>
                {measurement && (
                  <span className="inline-flex items-center gap-1 text-sage">
                    <CheckCircle2 className="h-3 w-3" />
                    Err {measurement.calibrationErrorMm} mm
                  </span>
                )}
              </div>

              <svg
                viewBox={`-18 -18 ${A4_HEIGHT_MM + 36} ${A4_WIDTH_MM + 36}`}
                className="h-[135px] w-full rounded-lg border border-hairline bg-sheet"
              >
                <rect
                  x={0}
                  y={0}
                  width={A4_HEIGHT_MM}
                  height={A4_WIDTH_MM}
                  fill="#F8FAFC"
                  stroke="#2563EB"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                />
                <text
                  x={A4_HEIGHT_MM - 6}
                  y={16}
                  textAnchor="end"
                  fill="#2563EB"
                  fontSize={11}
                  fontFamily="monospace"
                >
                  A4 297×210mm
                </text>
                {measurement && (
                  <polygon
                    points={polyStr(measurement.rectifiedMm)}
                    fill="#059669"
                    fillOpacity={0.25}
                    stroke="#059669"
                    strokeWidth={3}
                  />
                )}
              </svg>

              {/* Measured Dimensions Readout */}
              {!measurement && (
                <p role="status" className="mt-3 text-xs text-coral">
                  {isZh
                    ? "四個角點無法構成有效四邊形，請拖曳角點讓 A4 紙與商品輪廓各自圍成四邊形。"
                    : "The corner points do not form a valid shape. Drag them so the A4 sheet and the item each form a 4-sided outline."}
                </p>
              )}
              {measurement && (
                <div className="mt-3 grid grid-cols-2 gap-2 font-mono">
                  <div className="rounded-lg border border-hairline bg-sheet px-3 py-2">
                    <div className="text-xs text-steel">
                      {isZh ? "量測長度 (L)" : "Measured Length"}
                    </div>
                    <div className="text-sm font-bold text-ink tabular-nums">
                      {(measurement.lengthMm / 10).toFixed(1)} cm{" "}
                      <span className="text-xs font-normal text-cobalt">
                        ({measurement.lengthIn}&quot;)
                      </span>
                    </div>
                  </div>
                  <div className="rounded-lg border border-hairline bg-sheet px-3 py-2">
                    <div className="text-xs text-steel">
                      {isZh ? "量測寬度 (W)" : "Measured Width"}
                    </div>
                    <div className="text-sm font-bold text-ink tabular-nums">
                      {(measurement.widthMm / 10).toFixed(1)} cm{" "}
                      <span className="text-xs font-normal text-cobalt">
                        ({measurement.widthIn}&quot;)
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Height, Weight & SKU Controls */}
            <div className="space-y-2.5 rounded-xl border border-hairline bg-sheet p-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="font-mono text-xs text-steel">
                    {isZh
                      ? "商品高度 (cm，請手動量；照片只能量底面長寬)"
                      : "Height (cm, measure by hand — the photo gives the footprint only)"}
                    : {heightCm} cm
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={30}
                    step={0.5}
                    value={heightCm}
                    onChange={(e) => setHeightCm(Number(e.target.value))}
                    className="studio-range mt-1 w-full"
                  />
                </label>
                <label className="block">
                  <span className="font-mono text-xs text-steel">
                    {isZh ? "重量 (lb)" : "Weight (lb)"}: {weightLb} lb
                  </span>
                  <input
                    type="range"
                    min={0.2}
                    max={15}
                    step={0.2}
                    value={weightLb}
                    onChange={(e) => setWeightLb(Number(e.target.value))}
                    className="studio-range mt-1 w-full"
                  />
                </label>
              </div>

              <label className="block">
                <span className="font-mono text-xs text-steel">
                  {isZh ? "商品編號 (SKU)" : "SKU Label"}
                </span>
                <input
                  type="text"
                  value={skuName}
                  onChange={(e) => setSkuName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-cobalt"
                />
              </label>

              <button
                type="button"
                disabled={!measurement}
                onClick={handleInject}
                className="mt-1 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-cobalt px-4 text-xs font-semibold text-white shadow-xs transition-all hover:bg-cobalt-hover disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {isZh
                    ? "一鍵丟進 3D 紙箱進行裝箱與摔落測試"
                    : "Inject Scanned Item into 3D Studio"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
