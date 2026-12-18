import { initials } from "@calci/shared";

/** A runner on the Wrapped screens: you in turmeric, everyone else neutral grey (FR-032). */
export function RunnerAvatar({
  name,
  avatarUrl,
  isYou,
  size,
}: {
  name: string;
  avatarUrl: string | null;
  isYou: boolean;
  size: number;
}) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.4) };
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- short-lived presigned S3 URL; next/image can't optimise it
      <img
        src={avatarUrl}
        alt=""
        width={size}
        height={size}
        style={style}
        className={`shrink-0 rounded-full border-2 object-cover ${isYou ? "border-accent-fill" : "border-line-strong grayscale"}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={style}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 font-semibold ${
        isYou ? "border-accent-fill bg-accent-fill text-on-accent-fill" : "border-line-strong bg-surface-2 text-ink"
      }`}
    >
      {initials(name)}
    </span>
  );
}
