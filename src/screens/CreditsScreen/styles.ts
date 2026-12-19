import { StyleSheet } from "react-native";
import { SPACING } from "../../theme";

export const styles = StyleSheet.create({
  licenseToggle: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  licenseLabel: { flex: 1 },
});
