export const APPEARANCE_LABELS = {
  dark: "Dark",
  light: "Light",
  device: "Follow device",
} as const;

export type AppearancePreference = keyof typeof APPEARANCE_LABELS;
export type ColorScheme = "dark" | "light";

export function parseAppearance(value: string | null): AppearancePreference {
  return value === "light" || value === "device" ? value : "dark";
}

export function resolveAppearance(
  preference: AppearancePreference,
  deviceScheme: ColorScheme | null | undefined,
): ColorScheme {
  return preference === "device" ? (deviceScheme ?? "dark") : preference;
}
