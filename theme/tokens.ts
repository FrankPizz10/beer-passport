/**
 * Non-color design tokens (P0.10): typography scale, spacing,
 * radii, border widths, sizing, elevation presets, and motion.
 *
 * Every value below is taken from the app's existing styles (the
 * inventory is recorded in docs/architecture.md): P0.10 named and
 * centralized the values the app already used; it selected none.
 * These scales are appearance-independent — the light and dark
 * themes share them; only semantic COLORS differ by appearance.
 *
 * The scales are `as const` objects: their keys are the closed set
 * of values shared components may consume. A primitive's props
 * accept token KEYS (e.g. `padding="md"`), never raw numbers, so an
 * arbitrary value fails typechecking at the component boundary.
 */
import type { TextStyle, ViewStyle } from "react-native";

/**
 * Fixed font-size steps. Most legacy screens still compute sizes
 * from the window width (Dimensions.get(...)); those are a known,
 * documented exception (see docs/architecture.md) because replacing
 * them would change rendered sizes. New code and shared primitives
 * use these steps, which come from the fixed sizes the app already
 * uses (version-gate screens, monitoring surfaces).
 */
export const fontSizes = {
  bodySmall: 15,
  body: 16,
  title: 24,
  display: 28,
} as const;
export type FontSizeKey = keyof typeof fontSizes;

/**
 * Font families (Heritage type style; see docs/heritage-theme.md).
 * `display` is the Heritage serif used for the wordmark, screen
 * titles, and beer and collection names. It names Fraunces, which
 * is loaded at app entry with expo-font. Consumers must tolerate the
 * platform fallback if loading fails. Body text sets no family: the platform
 * default sans (SF on iOS, Roboto on Android) is the body face.
 */
export const fontFamilies = {
  display: "Fraunces",
} as const;
export type FontFamilyKey = keyof typeof fontFamilies;

/** The loaded Fraunces asset is SemiBold. Native normal selects that face
 * without synthesizing another weight. Sizes remain owned by each role. */
export const displayTextStyle = {
  fontFamily: fontFamilies.display,
  fontWeight: "normal",
} as const satisfies TextStyle;

/** Shared feedback for actionable surfaces. */
export const interactionOpacity = { pressed: 0.82, disabled: 0.55 } as const;

/** Font weights the app uses: default text, gate secondary actions, emphasis. */
export const fontWeights = {
  regular: "400",
  semibold: "600",
  bold: "bold",
} as const satisfies Record<string, TextStyle["fontWeight"]>;
export type FontWeightKey = keyof typeof fontWeights;

/** Line heights paired with the font sizes that define them today. */
export const lineHeights = {
  bodySmall: 20,
  body: 22,
} as const;
export type LineHeightKey = keyof typeof lineHeights;

/**
 * Spacing scale (padding/margin/gap). 10 is the app's dominant
 * value by a wide margin; the rest of the scale is the observed
 * set. Off-scale values (e.g. 15, 28) still exist in screen-local
 * styles; they stay local until the owning screen migrates.
 */
export const spacing = {
  xs: 5,
  sm: 8,
  md: 10,
  lg: 12,
  xl: 16,
  xxl: 20,
  xxxl: 24,
  xxxxl: 32,
  huge: 40,
} as const;
export type SpacingKey = keyof typeof spacing;

/** Corner radii. 5 (sm) is the app's dominant radius. */
export const radii = {
  sm: 5,
  md: 8,
  lg: 12,
  xl: 15,
  xxl: 20,
} as const;
export type RadiusKey = keyof typeof radii;

/** Border widths: the app draws exactly one width today. */
export const borderWidths = {
  thin: 1,
} as const;
export type BorderWidthKey = keyof typeof borderWidths;

/** Sizing contracts shared across components. */
export const sizing = {
  /**
   * Minimum touch target (48pt): the accessibility contract the
   * version-gate screens established; all shared primitives honor it.
   */
  minTouchTarget: 48,
  /** Minimum width for full-width call-to-action buttons (gate screens). */
  buttonMinWidth: 200,
} as const;
export type SizingKey = keyof typeof sizing;

/**
 * Elevation presets: the two shadow treatments the app actually
 * uses, named by purpose. iOS consumes the shadow* fields; Android
 * consumes `elevation`. Both are carried in one preset so a surface
 * looks consistent across platforms.
 */
export const elevation = {
  none: {
    shadowColor: "black",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  /** The legacy card shadow (theme/styles.ts basicCard). */
  card: {
    shadowColor: "black",
    shadowOffset: { width: 1, height: 1 },
    shadowOpacity: 0.5,
    shadowRadius: 5,
    elevation: 0,
  },
  /** The floating banner shadow (version-gate update banner). */
  raised: {
    shadowColor: "black",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
} as const satisfies Record<string, ViewStyle>;
export type ElevationKey = keyof typeof elevation;

/**
 * Motion. The app has NO tokenized animation today: no component
 * runs Animated/LayoutAnimation (loading is shown with the native
 * ActivityIndicator). The category exists so the first animated
 * component adds its durations here — with a design decision —
 * instead of scattering literals. Until then the only duration is
 * `none`.
 */
export const motion = {
  durations: {
    none: 0,
  },
} as const;
export type MotionDurationKey = keyof typeof motion.durations;
