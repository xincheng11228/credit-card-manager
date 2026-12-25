type CardIdentity = {
  id: number;
  bank: string;
  name: string;
};

const FALLBACK_THEMES: [number, number, number][] = [
  [222, 55, 26],
  [268, 45, 28],
  [160, 48, 22],
  [24, 60, 28],
  [338, 50, 26],
  [196, 55, 23],
  [285, 42, 26],
  [44, 60, 26],
  [145, 45, 23],
  [232, 48, 26],
  [310, 38, 24],
  [174, 42, 22],
  [5, 52, 26],
  [78, 38, 23],
];

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function cardFallbackBackground(card: CardIdentity): string {
  const key = `${card.bank}|${card.name}|${card.id}|8`;
  const [hue, saturation, lightness] =
    FALLBACK_THEMES[hashString(key) % FALLBACK_THEMES.length] ??
    FALLBACK_THEMES[0];
  const secondHue = (hue + 32) % 360;
  const thirdHue = (hue + 68) % 360;
  return `linear-gradient(135deg, hsl(${hue} ${saturation}% ${lightness}%) 0%, hsl(${secondHue} ${saturation}% ${
    lightness + 7
  }%) 55%, hsl(${thirdHue} ${Math.max(saturation - 10, 28)}% ${Math.max(
    lightness - 4,
    14,
  )}%) 100%)`;
}
