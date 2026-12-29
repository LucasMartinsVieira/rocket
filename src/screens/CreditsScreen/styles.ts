import { StyleSheet } from "react-native";
import { BORDER_RADIUS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  notices: {
    paddingLeft: SPACING.roomy,
    paddingRight: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: palette.surface,
  },
  notice: { gap: SPACING.xs },
  footer: {
    borderTopColor: palette.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: SPACING.xs,
  },
}));
