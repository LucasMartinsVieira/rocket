import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  content: { padding: SPACING.lg, gap: SPACING.md },
  previews: { flexDirection: "row", flexWrap: "wrap", marginTop: SPACING.md },
  choice: { flexGrow: 1, flexBasis: 84, gap: SPACING.sm },
  frame: {
    borderRadius: BORDER_RADIUS.md,
    padding: SPACING.xxs,
    borderWidth: 2,
    borderColor: palette.line,
  },
  selected: { borderColor: palette.violetText },
  largeSwatch: { width: "100%", height: 68, borderWidth: 0 },
  tick: { position: "absolute", top: SPACING.sm, right: SPACING.sm },
  caption: {
    color: palette.muted,
    fontSize: FONT_SIZES.small,
    textAlign: "center",
  },
  active: { color: palette.violetText, fontWeight: FONT_WEIGHTS.medium },
  optionLabel: {
    flex: 1,
    color: palette.ink,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.medium,
  },
  swatch: {
    width: 64,
    height: 40,
    flexDirection: "row",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: palette.faint,
    borderRadius: BORDER_RADIUS.sm,
  },
  swatchHalf: { flex: 1, padding: SPACING.compact, gap: SPACING.xs },
  swatchHeader: { width: "60%", height: 3, borderRadius: BORDER_RADIUS.xs },
  swatchCovers: { flex: 1, flexDirection: "row", gap: SPACING.xxs },
  swatchCover: { flex: 1, borderRadius: BORDER_RADIUS.xs },
  error: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    backgroundColor: palette.errorSurface,
    borderRadius: BORDER_RADIUS.md,
  },
  errorText: { color: palette.error, fontSize: FONT_SIZES.body },
  retry: {
    alignSelf: "flex-start",
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
  },
  retryText: {
    color: palette.ink,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.semibold,
  },
}));
