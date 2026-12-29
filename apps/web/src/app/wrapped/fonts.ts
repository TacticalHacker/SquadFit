import { Barlow_Condensed } from "next/font/google";

/**
 * Feature 038 / 045: Wrapped's big numbers and headings use the app's chalkboard display face, Barlow Condensed, set
 * as `--font-barlow` on the Wrapped root so the `num` and `font-display` utilities pick it up. Declared here as well
 * as in `app/(app)/layout.tsx` because /wrapped sits outside that layout; body text stays IBM Plex Sans.
 */
export const barlowDisplay = Barlow_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["700", "800"],
});
