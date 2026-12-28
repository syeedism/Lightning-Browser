import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Idea: a high-voltage plate. Signal yellow marks what is live (the open tab, go), graphite enamel holds the
// controls, lettering is condensed caps (Barlow Condensed), and things snap into place.
// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#f7f7f8",
    foreground: "#16171a",
    card: "#ffffff",
    cardForeground: "#16171a",
    primary: "#ffd60a",
    primaryForeground: "#16171a",
    secondary: "#e9e9ec",
    secondaryForeground: "#16171a",
    muted: "#e9e9ec",
    mutedForeground: "#5c5d64",
    destructive: "#c81e1e",
    destructiveForeground: "#ffffff",
    border: "#e4e4e7",
    input: "#e9e9ec",
    chrome: "#16171a",
    chromeRaised: "#2c2e34",
    chromeForeground: "#ffffff",
    chromeMuted: "#aaacb4",
  },
  dark: {
    background: "#0e0f11",
    foreground: "#f5f5f7",
    card: "#1c1d21",
    cardForeground: "#f5f5f7",
    primary: "#ffd60a",
    primaryForeground: "#16171a",
    secondary: "#26282d",
    secondaryForeground: "#f5f5f7",
    muted: "#26282d",
    mutedForeground: "#a0a2aa",
    destructive: "#ff6358",
    destructiveForeground: "#16171a",
    border: "#303238",
    input: "#26282d",
    chrome: "#1c1d21",
    chromeRaised: "#34363d",
    chromeForeground: "#ffffff",
    chromeMuted: "#aaacb4",
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
