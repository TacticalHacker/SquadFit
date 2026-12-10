import { unstable_rethrow } from "next/navigation";
import { OFFLINE_COPY } from "./plain";

/** The request never reached the server: no signal in the gym, or a new deploy replaced the action. */
export type Unsent = { ok: false; code: "NETWORK"; error: string };

/**
 * Runs a Server Action call from the browser. A request that fails in transit rejects instead of returning a result,
 * and inside a transition that would reach the error boundary mid-workout; this turns it into an ordinary failure the
 * screen can show. Next's own redirect and notFound signals still pass through.
 */
export async function send<T>(call: () => Promise<T>, error: string = OFFLINE_COPY.generic): Promise<T | Unsent> {
  try {
    return await call();
  } catch (err) {
    unstable_rethrow(err);
    return { ok: false, code: "NETWORK", error };
  }
}
