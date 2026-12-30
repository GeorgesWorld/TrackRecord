import Link from "next/link";

export default function NotFound() {
  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-4xl flex-col items-center justify-center px-6 py-20 text-center">
      <p className="text-xs font-medium tracking-[0.22em] text-accent uppercase">
        404
      </p>
      <h1 className="mt-4 flex flex-wrap justify-center gap-x-3 gap-y-1 font-display text-4xl leading-tight tracking-tight text-balance sm:text-5xl">
        {["Page Not Found", "Page Not Found", "Page Not Found", "Page Not Found..."].map(
          (phrase, index) => (
            <span
              key={index}
              className={index === 3 ? "text-muted" : "text-cream"}
            >
              {phrase}
            </span>
          ),
        )}
      </h1>
      <p className="mt-6 max-w-md text-base leading-relaxed text-muted">
        Woops looks like you found a broken record!
      </p>
      <Link
        href="/"
        className="mt-8 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-accent/90"
      >
        Back to My TrackRecord
      </Link>
    </div>
  );
}
