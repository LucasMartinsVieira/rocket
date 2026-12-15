import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  meta: { color: palette.muted, fontSize: FONT_SIZES.label },
  scorePanel: {
    padding: SPACING.md,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.md,
    backgroundColor: palette.surface,
    borderRadius: BORDER_RADIUS.md,
  },
  scoreItem: { flexBasis: 124, flexGrow: 1, flexShrink: 1, gap: SPACING.xs },
  scoreLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
  },
  scoreLabel: { flexShrink: 1 },
  scoreIcon: {
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.surfaceHighest,
    borderRadius: BORDER_RADIUS.pill,
  },
  scoreValue: {
    color: palette.ink,
    fontSize: FONT_SIZES.title,
    fontWeight: FONT_WEIGHTS.bold,
  },
}));
