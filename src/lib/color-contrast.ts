type RGB = readonly [number, number, number];

function parseHexColor(value: string | null | undefined): RGB | null {
  if (typeof value !== "string") return null;
  const raw = value.trim().replace(/^#/, "");
  const hex = raw.length === 3 ? raw.split("").map(part => part + part).join("") : raw;
  if (!/^[\da-fA-F]{6}$/.test(hex)) return null;
  return [0, 2, 4].map(index => Number.parseInt(hex.slice(index, index + 2), 16)) as unknown as RGB;
}

function luminance([red, green, blue]: RGB): number {
  const linear = [red, green, blue].map(channel => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function getContrastRatio(foreground: string, background: string): number {
  const front = parseHexColor(foreground);
  const back = parseHexColor(background);
  if (!front || !back) return 0;
  const values = [luminance(front), luminance(back)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

export function getAccessibleTextColor(
  preferred: string | null | undefined,
  background: string | null | undefined,
  minimumRatio = 4.5
): string {
  const safeBackground = parseHexColor(background) ? background! : "#173b2c";
  if (preferred && getContrastRatio(preferred, safeBackground) >= minimumRatio) return preferred;
  const light = "#fffaf1";
  const dark = "#18251f";
  return getContrastRatio(light, safeBackground) >= getContrastRatio(dark, safeBackground) ? light : dark;
}
