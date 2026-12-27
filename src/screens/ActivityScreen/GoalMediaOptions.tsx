import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { useActivityStyles } from "../../components/ActivityControls";
import { Icon, MEDIA_TYPE_ICONS } from "../../components/Icon";
import { mediaLabels } from "../../goals";
import { MEDIA_TYPES, type MediaType } from "../../model";
import { usePalette } from "../../themeContext";
import { useEditorStyles } from "./editor.styles";

export function GoalMediaOptions({
  value,
  onChange,
  disabled = false,
}: {
  value: MediaType | "All";
  onChange: (value: MediaType) => void;
  disabled?: boolean;
}) {
  const editor = useEditorStyles();
  const s = useActivityStyles();
  const palette = usePalette();
  const { width, fontScale = 1 } = useWindowDimensions();
  const narrow = Math.min(width, 640) / fontScale < 320;
  return (
    <View style={editor.mediaGrid}>
      {MEDIA_TYPES.map((type) => {
        const checked = value === type;
        return (
          <Pressable
            key={type}
            accessibilityRole="radio"
            accessibilityLabel={mediaLabels[type]}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => onChange(type)}
            style={({ pressed }) => [
              editor.mediaOption,
              narrow && editor.twoColumns,
              checked && editor.selectedMedia,
              pressed && s.pressed,
            ]}
          >
            <Icon
              name={MEDIA_TYPE_ICONS[type]}
              size={22}
              color={checked ? palette.violetText : palette.muted}
            />
            <Text style={[editor.choiceLabel, checked && editor.selectedLabel]}>
              {mediaLabels[type]}
            </Text>
            {checked ? (
              <View style={editor.marker}>
                <Icon
                  name="check"
                  size={12}
                  strokeWidth={3}
                  color={palette.onViolet}
                />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
