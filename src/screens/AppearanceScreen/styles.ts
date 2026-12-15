import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  content: { padding: SPACING.lg, gap: SPACING.md },
  options: { gap: SPACING.sm },
  option: {
    minHeight: 68,
    padding: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: BORDER_RADIUS.md,
  },
  selectedOption: {
    borderColor: palette.violetText,
    backgroundColor: palette.violetWash,
  },
  pressed: { opacity: 0.75 },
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
  mark: {
    width: 22,
    height: 22,
    borderRadius: BORDER_RADIUS.pill,
    borderWidth: 1,
    borderColor: palette.faint,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedMark: {
    borderColor: palette.violet,
    backgroundColor: palette.violet,
  },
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
