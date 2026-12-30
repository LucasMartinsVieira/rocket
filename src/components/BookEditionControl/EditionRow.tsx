import { Pressable, Text, View } from "react-native";
import type { BookEdition } from "../../model";
import { usePalette } from "../../themeContext";
import { Icon } from "../Icon";
import { Cover } from "../MediaUI";
import { useStyles } from "./styles";

type Props = {
  item: BookEdition;
  workTitle: string;
  selected: boolean;
  isbnMatch: boolean;
  disabled: boolean;
  onPress: () => void;
};

export function EditionRow({
  item,
  workTitle,
  selected,
  isbnMatch,
  disabled,
  onPress,
}: Props) {
  const styles = useStyles();
  const palette = usePalette();
  const title = item.title || workTitle;
  const format = item.format.charAt(0).toUpperCase() + item.format.slice(1);
  const facts = [item.language, format].filter(Boolean).join(" · ");
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        selected && styles.selected,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
    >
      <View
        style={styles.cover}
        importantForAccessibility="no-hide-descendants"
      >
        <Cover uri={item.coverUri} title={title} type="Book" />
      </View>
      <View style={[styles.info, styles.rowInfo]}>
        <View style={styles.heading}>
          <Text style={[styles.title, styles.publisher]}>
            {item.publisher || title || "Untitled edition"}
          </Text>
          {item.publicationYear ? (
            <Text style={styles.year}>{item.publicationYear}</Text>
          ) : null}
        </View>
        {item.publisher && title && title !== workTitle ? (
          <Text style={styles.fact}>{title}</Text>
        ) : null}
        {facts ? <Text style={styles.fact}>{facts}</Text> : null}
        {item.isbns.length ? (
          <Text style={styles.isbn}>ISBN {item.isbns.join(" / ")}</Text>
        ) : null}
        {selected || isbnMatch ? (
          <View style={styles.markers}>
            {selected ? (
              <View style={styles.check}>
                <Icon name="circleCheck" size={16} color={palette.violetText} />
                <Text style={styles.marker}>Selected</Text>
              </View>
            ) : null}
            {isbnMatch ? <Text style={styles.marker}>ISBN match</Text> : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
