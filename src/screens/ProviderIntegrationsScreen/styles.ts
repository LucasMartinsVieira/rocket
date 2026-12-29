import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  fill: { flex: 1 },
  dim: { opacity: 0.55 },
  providers: { marginTop: SPACING.md },
  flexible: {
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: SPACING.sm,
  },
  identity: { flexBasis: 118, flexShrink: 1 },
  status: {
    maxWidth: "100%",
    flexDirection: "row",
    gap: SPACING.xs,
    alignItems: "center",
    paddingVertical: SPACING.compact,
  },
  setup: {
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.pill,
    backgroundColor: palette.violetWash,
  },
  saved: { color: palette.muted, fontWeight: FONT_WEIGHTS.medium },
  notice: {
    backgroundColor: palette.surface,
    borderRadius: BORDER_RADIUS.lg,
    gap: SPACING.sm,
    padding: SPACING.lg,
  },
  storage: { gap: SPACING.md },
  privacy: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
  },
  inputRow: { position: "relative", justifyContent: "center" },
  secretInput: { paddingRight: 52 },
  eye: {
    width: 48,
    height: 48,
    position: "absolute",
    right: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  remove: {
    minHeight: 48,
    paddingVertical: SPACING.sm,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: SPACING.sm,
  },
  removeLabel: {
    color: palette.error,
    fontWeight: FONT_WEIGHTS.medium,
    fontSize: FONT_SIZES.small,
    flexShrink: 1,
  },
}));
