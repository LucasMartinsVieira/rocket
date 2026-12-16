import { FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

const minimumWideCoverWidth = 160;
const coverGap = SPACING.lg;

export function getWideCoverGrid(windowWidth: number) {
  const contentWidth = Math.max(0, windowWidth - 2 * SPACING.lg);
  const columns = Math.max(
    1,
    Math.floor((contentWidth + coverGap) / (minimumWideCoverWidth + coverGap)),
  );
  const cardWidth = (contentWidth - (columns - 1) * coverGap) / columns;
  return { columns, cardWidth };
}

export const useLayoutStyles = createThemedStyles((palette) => ({
  screen: { flex: 1, backgroundColor: palette.background },
  chipRail: {
    gap: SPACING.sm,
    alignItems: "center",
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xs,
  },
  horizontalFilterRail: { flexGrow: 0, flexShrink: 0, height: 52 },
  fill: { flex: 1 },
  wideGrid: { justifyContent: "flex-start", columnGap: coverGap },
  emptyTitle: {
    color: palette.ink,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.bold,
    marginTop: SPACING.roomy,
    textAlign: "center",
  },
  emptyBody: {
    color: palette.muted,
    fontSize: FONT_SIZES.label,
    lineHeight: 19,
    textAlign: "center",
    marginTop: SPACING.compact,
  },
  modalHeader: {
    minHeight: 58,
    paddingHorizontal: SPACING.roomy,
    backgroundColor: palette.background,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    color: palette.ink,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.bold,
  },
}));
