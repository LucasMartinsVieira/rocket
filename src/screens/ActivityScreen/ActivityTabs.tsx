import { Pressable, Text, View } from "react-native";
import { Action, useActivityStyles } from "../../components/ActivityControls";
import { useStyles } from "./styles";

export function ActivityTabs({
  section,
  onChange,
  onToday,
}: {
  section: "Calendar" | "Goals";
  onChange: (value: "Calendar" | "Goals") => void;
  onToday?: () => void;
}) {
  const styles = useStyles();
  const s = useActivityStyles();
  return (
    <View style={styles.tabs}>
      {(["Calendar", "Goals"] as const).map((name) => (
        <Pressable
          key={name}
          accessibilityRole="tab"
          accessibilityState={{ selected: name === section }}
          onPress={() => onChange(name)}
          style={[styles.tab, name === section && styles.selected]}
        >
          <Text style={[styles.tabText, name === section && styles.activeText]}>
            {name}
          </Text>
        </Pressable>
      ))}
      <View style={s.fill} />
      {onToday ? <Action label="Today" onPress={onToday} /> : null}
    </View>
  );
}
