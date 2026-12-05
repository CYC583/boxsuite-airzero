"use client";

import React, { Component, useEffect, useRef, useState } from "react";
import { Box, RotateCcw } from "lucide-react";
import type { Dictionary } from "@/i18n/translations";

/**
 * Guards a react-three-fiber canvas so a device without WebGL (VMs, old laptops,
 * browsers that ran out of GPU contexts) shows an inline card instead of a blank
 * area. The rest of the page never depends on the 3D view.
 *
 * Three ways the 3D view can fail, all ending in the same fallback card:
 * - "no-webgl": no WebGL context can be created, checked before the canvas (and
 *   its three.js chunk) is mounted;
 * - "context-lost": the browser dropped the GPU context (`webglcontextlost`);
 * - "error": anything thrown while loading or rendering the 3D tree.
 */

type FailureReason = "no-webgl" | "context-lost" | "error";

let webglSupportCache: boolean | null = null;

export function detectWebGL(): boolean {
  if (webglSupportCache !== null) return webglSupportCache;
  try {
    const probe = document.createElement("canvas");
    const gl = (probe.getContext("webgl2") ??
      probe.getContext("webgl") ??
      probe.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    webglSupportCache = gl !== null;
    // Release the probe at once: browsers cap the number of live WebGL contexts.
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webglSupportCache = false;
  }
  return webglSupportCache;
}

interface BoundaryProps {
  onError: (error: unknown) => void;
  children: React.ReactNode;
}

class Canvas3DErrorBoundary extends Component<BoundaryProps, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }

  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

interface Safe3DProps {
  /** Fallback card text in the current language (`t.fallback3d`). */
  labels: Dictionary["fallback3d"];
  children: React.ReactNode;
  /** Classes for the wrapper; it keeps the size of the 3D view it replaces. */
  className?: string;
  /** Where the fallback card sits inside the wrapper (flex alignment, padding). */
  fallbackClassName?: string;
}

export function Safe3D({
  labels: t,
  children,
  className = "",
  fallbackClassName = "items-center justify-center p-4",
}: Safe3DProps) {
  // null until checked on the client (the server cannot know, and must match the first render)
  const [webglSupported, setWebglSupported] = useState<boolean | null>(null);
  const [failure, setFailure] = useState<FailureReason | null>(null);
  const [attempt, setAttempt] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setWebglSupported(detectWebGL());
  }, []);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    // `webglcontextlost` does not bubble, but a capture listener on an ancestor still sees it.
    const onContextLost = () => setFailure("context-lost");
    wrapper.addEventListener("webglcontextlost", onContextLost, true);
    return () => wrapper.removeEventListener("webglcontextlost", onContextLost, true);
  }, []);

  const reason: FailureReason | null = webglSupported === false ? "no-webgl" : failure;

  return (
    <div ref={wrapperRef} className={className}>
      {reason ? (
        <div className={`flex h-full w-full ${fallbackClassName}`}>
          <div
            role="status"
            data-testid="webgl-fallback"
            data-reason={reason}
            className="studio-card w-full max-w-md p-4 sm:p-5"
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-stone">
                <Box className="h-4 w-4 text-steel" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{t.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate">{t.body}</p>
                {reason !== "no-webgl" && (
                  <button
                    type="button"
                    onClick={() => {
                      setFailure(null);
                      setAttempt((n) => n + 1);
                    }}
                    className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-hairline bg-stone px-3 text-xs font-medium text-slate transition-colors hover:text-ink"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{t.retry}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : webglSupported ? (
        <Canvas3DErrorBoundary
          key={attempt}
          onError={(error) => {
            console.warn("[BoxSuite] 3D preview failed, showing the fallback card.", error);
            setFailure("error");
          }}
        >
          {children}
        </Canvas3DErrorBoundary>
      ) : null}
    </div>
  );
}
