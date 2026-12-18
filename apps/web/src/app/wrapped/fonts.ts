import { IBM_Plex_Sans } from "next/font/google";

/**
 * Feature 038: the bold face for Wrapped's big numbers and share image. Declared here, not in the root layout, so
 * only /wrapped loads the extra font file (the rest of the app stays at 400/500/600).
 */
export const plexDisplay = IBM_Plex_Sans({
  variable: "--font-plex-sans-display",
  subsets: ["latin"],
  weight: "700",
});
