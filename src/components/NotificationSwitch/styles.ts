import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

const trackWidth = 48;
const trackHeight = 28;
const thumbSize = trackHeight - 2 * SPACING.xs;
export const thumbTravel = trackWidth - trackHeight;

export const useStyles = createThemedStyles((palette) => ({
  row: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  copy: { flex: 1, gap: SPACING.xs },
  label: { color: palette.ink, fontSize: FONT_SIZES.body },
  heading: { fontSize: FONT_SIZES.subtitle, fontWeight: FONT_WEIGHTS.semibold },
  description: {
    color: palette.muted,
    fontSize: FONT_SIZES.small,
    lineHeight: 20,
  },
  track: {
    width: trackWidth,
    height: trackHeight,
    padding: SPACING.xs,
    borderRadius: BORDER_RADIUS.pill,
  },
  thumb: {
    width: thumbSize,
    height: thumbSize,
    borderRadius: BORDER_RADIUS.pill,
  },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
}));
