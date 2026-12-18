import { getImageProps, type StaticImageData } from "next/image";
import loaderDark from "@/assets/brand/loader-dark.webp";
import loaderLight from "@/assets/brand/loader-light.webp";
import loaderStillDark from "@/assets/brand/loader-still-dark.png";
import loaderStillLight from "@/assets/brand/loader-still-light.png";
import logoDark from "@/assets/brand/logo-dark.png";
import logoLight from "@/assets/brand/logo-light.png";

/*
 * Brand assets (official logo, cut out of the supplied artwork with its background removed).
 * Dark mode uses the original white + lime; light mode uses ink + a deep olive, because white and lime are
 * unreadable on paper. A <picture> picks one by the OS theme, so the browser fetches only that file.
 * Files are static imports: hashed URLs, cached for good. They are already small, so no optimiser pass.
 */

const DARK = "(prefers-color-scheme: dark)";
const STILL = "(prefers-reduced-motion: reduce)";

function src(image: StaticImageData) {
  return getImageProps({ src: image, alt: "", unoptimized: true }).props.src;
}

/**
 * The wordmark. Size it by height (`h-6 w-auto`); the alt text is the name, so it can stand in an `<h1>`.
 * `dark` pins the dark art on screens that are dark whatever the OS says (/wrapped).
 */
export function Logo({ className = "h-6 w-auto", alt = "SquadFit", dark = false }: { className?: string; alt?: string; dark?: boolean }) {
  // Eager is safe here: a <picture> fetches only the matching source (the lazy default is for two <Image>s).
  const { props } = getImageProps({ src: dark ? logoDark : logoLight, alt, unoptimized: true, loading: "eager" });
  return (
    <picture className="contents">
      {dark ? null : <source media={DARK} srcSet={src(logoDark)} />}
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
      <img {...props} fetchPriority="high" className={className} />
    </picture>
  );
}

/**
 * Loading screen: the animated logo (the flame on the "i" flickers). It fades in after a short delay so a fast
 * load never flashes it; with reduced motion it shows a still frame. `compact` sits inside a page section.
 */
export function BrandLoader({ compact = false, dark = false }: { compact?: boolean; dark?: boolean }) {
  const { props } = getImageProps({ src: dark ? loaderDark : loaderLight, alt: "", unoptimized: true });
  return (
    <div
      role="status"
      className={`brand-loader flex w-full items-center justify-center ${compact ? "py-8" : "min-h-[50vh]"}`}
    >
      <picture className="contents">
        {dark ? null : <source media={`${STILL} and ${DARK}`} srcSet={src(loaderStillDark)} />}
        <source media={STILL} srcSet={src(dark ? loaderStillDark : loaderStillLight)} />
        {dark ? null : <source media={DARK} srcSet={src(loaderDark)} />}
        {/* eslint-disable-next-line jsx-a11y/alt-text -- decorative; the status text below names it */}
        <img {...props} className={compact ? "h-auto w-32" : "h-auto w-44"} />
      </picture>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
