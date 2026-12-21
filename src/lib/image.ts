export function cssBackgroundImage(
  src: string | null | undefined,
): string | undefined {
  if (!src) return undefined;
  const safe = src
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\r\n]/g, "");
  return `url("${safe}")`;
}
