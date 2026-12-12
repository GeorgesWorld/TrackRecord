"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useFocusTrap } from "./use-focus-trap";
import { CloseIcon } from "./wall-icons";

type RecordWallTutorialProps = {
  isTouch: boolean;
  reducedMotion: boolean;
  onClose: () => void;
};

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-line/80 bg-ink/50 px-1.5 py-0.5 font-sans text-[10px] text-muted">
      {children}
    </kbd>
  );
}

export function RecordWallTutorial({
  isTouch,
  reducedMotion,
  onClose,
}: RecordWallTutorialProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement | null>(null);
  const [step, setStep] = useState(0);

  const steps = [
    {
      title: "Move around",
      body: isTouch
        ? "Drag with one finger to pan. Pinch to change the size of the covers."
        : "Scroll or drag to pan around the wall. Use the arrow keys if you prefer.",
    },
    {
      title: "Change the size",
      body: "Use + and −, or Ctrl/Cmd with the scroll wheel, to make the covers bigger or smaller.",
    },
    {
      title: "Lift a sleeve",
      body: "Click an album to flip it over. The back holds the tracklist, your rating, notes, release details and links. Flip it again to see the front artwork.",
    },
    {
      title: "Picture Frame",
      body: "Press P for an ambient wall. One cover changes every 20 seconds by default, with a suitable grid, Best fit or Borderless.",
    },
    {
      title: "The quiet controls",
      body: isTouch
        ? "Tap the handle at the bottom edge to show the controls. Pin them if you want them to stay. F is fullscreen and ? brings these tips back."
        : "Move the pointer to the bottom edge to reveal the controls. Pin them if you want them to stay. F is fullscreen, P is Picture Frame and ? brings these tips back.",
    },
  ];

  useFocusTrap(true, dialogRef, onClose, nextButtonRef);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setStep((current) => Math.min(steps.length - 1, current + 1));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setStep((current) => Math.max(0, current - 1));
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [steps.length]);

  const current = steps[step];
  const last = step === steps.length - 1;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-ink/75 backdrop-blur-md"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wall-tutorial-title"
        className={`relative w-full max-w-lg rounded-2xl border border-line bg-surface p-5 shadow-2xl sm:p-6 ${
          reducedMotion ? "" : "animate-[menu-in_180ms_ease-out]"
        }`}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-medium tracking-[0.22em] text-accent uppercase">
              Record Wall · {step + 1} of {steps.length}
            </p>
            <h2
              id="wall-tutorial-title"
              className="mt-2 font-display text-2xl leading-tight"
            >
              {current.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tips"
            className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-muted transition-colors hover:border-line/80 hover:text-cream focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            <CloseIcon className="size-3.5" />
          </button>
        </div>

        <p className="mt-4 min-h-16 text-sm leading-relaxed text-muted">
          {current.body}
        </p>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {step === 0 ? (
            <>
              <Kbd>Scroll</Kbd>
              <Kbd>Drag</Kbd>
              <Kbd>←↑↓→</Kbd>
            </>
          ) : step === 1 ? (
            <>
              <Kbd>+</Kbd>
              <Kbd>−</Kbd>
              <Kbd>Ctrl/⌘ + wheel</Kbd>
            </>
          ) : step === 2 ? (
            <>
              <Kbd>Click</Kbd>
              <Kbd>Enter</Kbd>
            </>
          ) : step === 3 ? (
            <>
              <Kbd>P</Kbd>
              <Kbd>1×1</Kbd>
              <Kbd>20s</Kbd>
            </>
          ) : (
            <>
              <Kbd>F</Kbd>
              <Kbd>P</Kbd>
              <Kbd>?</Kbd>
              <Kbd>Esc</Kbd>
            </>
          )}
        </div>

        <div className="mt-7 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {steps.map((_, index) => (
              <span
                key={index}
                className={`h-1.5 rounded-full transition-all ${
                  index === step
                    ? "w-5 bg-accent"
                    : "w-1.5 bg-line"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep((currentStep) => currentStep - 1)}
                className="rounded-md px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-cream focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              >
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-md px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-cream focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              >
                Skip
              </button>
            )}

            <button
              ref={nextButtonRef}
              type="button"
              onClick={() => {
                if (last) onClose();
                else setStep((currentStep) => currentStep + 1);
              }}
              className="rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-accent/90 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
            >
              {last ? "Done" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
