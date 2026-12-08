"use client";

import { useEffect } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { TRANSLATIONS } from "@/i18n/translations";

// App-level error boundary: an uncaught render error shows this card instead of a white page.
// The chosen locale lives in page state that is gone at this point, so both languages are shown.
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[BoxSuite] page error:", error);
  }, [error]);

  const en = TRANSLATIONS.en.errorPage;
  const zh = TRANSLATIONS["zh-TW"].errorPage;

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-mist px-4 py-10">
      <div role="alert" className="studio-card w-full max-w-md p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-coral-border bg-coral-soft">
            <AlertCircle className="h-4 w-4 text-coral" />
          </span>
          <div className="min-w-0 space-y-3">
            <div>
              <h1 className="text-base font-semibold text-ink">{en.title}</h1>
              <p className="mt-1 text-xs leading-relaxed text-slate">{en.body}</p>
            </div>
            <div lang="zh-TW">
              <p className="text-sm font-semibold text-ink">{zh.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate">{zh.body}</p>
            </div>
            <button
              type="button"
              onClick={reset}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-semibold text-white shadow-xs transition-all hover:bg-ink/90"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                {en.retry} · {zh.retry}
              </span>
            </button>
            {error.digest && (
              <p className="font-mono text-[10px] text-steel">ref {error.digest}</p>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
