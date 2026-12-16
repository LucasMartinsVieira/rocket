import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  section: {
    borderTopWidth: 1,
    borderTopColor: palette.line,
    marginTop: SPACING.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  cover: {
    width: 40,
    aspectRatio: 2 / 3,
    overflow: "hidden",
    borderRadius: BORDER_RADIUS.md,
  },
  copy: { flex: 1 },
  heading: {
    color: palette.ink,
    fontSize: FONT_SIZES.heading,
    fontWeight: FONT_WEIGHTS.medium,
  },
  title: { color: palette.ink, fontSize: FONT_SIZES.body },
  meta: { color: palette.muted, fontSize: FONT_SIZES.label },
  group: { marginTop: SPACING.md },
  pressed: { backgroundColor: palette.surface },
}));
