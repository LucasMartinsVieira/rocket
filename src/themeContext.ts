import { createContext, useContext } from "react";
import {
  type ImageStyle,
  StyleSheet,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { darkPalette, lightPalette, type Palette } from "./theme";

export const PaletteContext = createContext(darkPalette);

export function usePalette() {
  return useContext(PaletteContext);
}

export function createThemedStyles<
  const Styles extends Record<string, ViewStyle | TextStyle | ImageStyle>,
>(create: (palette: Palette) => Styles) {
  const dark = StyleSheet.create(create(darkPalette));
  const light = StyleSheet.create(create(lightPalette));

  // biome-ignore lint/correctness/noComponentHookFactories: Sheets call this once at module scope.
  return function useThemedStyles() {
    return usePalette() === lightPalette ? light : dark;
  };
}
