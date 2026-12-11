const DOTS = Array.from({ length: 28 }, (_, i) => i);

/** Feature 032: gold string lights on the header's bottom edge. Decoration only. */
export function SeasonLights() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-1/2">
      <div className="mx-auto flex max-w-2xl justify-between px-4">
        {DOTS.map((i) => {
          const twinkles = i % 3 === 0;
          return (
            <span
              key={i}
              // Phones get every other dot, so the row isn't crowded.
              className={`size-1 rounded-full bg-accent ${i % 2 === 1 ? "hidden sm:block" : ""} ${twinkles ? "twinkle" : ""}`}
              style={twinkles ? { animationDelay: `${(i % 7) * 0.35}s` } : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}
