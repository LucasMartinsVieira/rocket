import { Pressable, Text, View } from "react-native";
import { usePalette } from "../../themeContext";
import { Icon } from "../Icon";
import { useActionStyles } from "../shared/actions.styles";
import { useFormStyles } from "../shared/form.styles";
import { styles } from "./styles";

export function RatingStars({
  value,
  onChange,
  disabled = false,
  compact = false,
}: {
  value: number | null;
  onChange: (rating: number | null) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const palette = usePalette();
  const actionStyles = useActionStyles();
  const formStyles = useFormStyles();
  return (
    <View style={styles.ratingRow}>
      {[1, 2, 3, 4, 5].map((rating) => (
        <Pressable
          key={rating}
          onPress={() => onChange(rating)}
          disabled={disabled}
          style={({ pressed }) => [
            styles.ratingStarButton,
            pressed && styles.dim,
          ]}
          accessibilityRole="radio"
          accessibilityLabel={`${rating} ${rating === 1 ? "star" : "stars"}`}
          accessibilityState={{ selected: value === rating, disabled }}
        >
          <Icon
            name="star"
            size={24}
            color={rating <= (value ?? 0) ? palette.secondary : palette.faint}
            fill={rating <= (value ?? 0) ? palette.secondary : "none"}
          />
        </Pressable>
      ))}
      {value !== null ? (
        <Pressable
          onPress={() => onChange(null)}
          disabled={disabled}
          style={({ pressed }) => [styles.ratingClear, pressed && styles.dim]}
          accessibilityRole="button"
          accessibilityLabel="Clear rating"
          accessibilityState={{ disabled }}
        >
          <Text style={actionStyles.quietActionText}>Clear</Text>
        </Pressable>
      ) : compact ? null : (
        <Text style={formStyles.helperText}>Unrated</Text>
      )}
    </View>
  );
}
