import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  type CatalogResult,
  type CreatorCredit,
  mergeCreatorCredits,
} from "../../catalog";
import { loadAdditionalCredits } from "../../creatorWorks";
import { CREATOR_ROLE } from "../../model";
import { FONT_SIZES, SPACING } from "../../theme";
import { createThemedStyles, usePalette } from "../../themeContext";
import { Icon } from "../Icon";

export function CreatorCredits({
  title,
  onCreator,
}: {
  title: CatalogResult;
  onCreator: (credit: CreatorCredit) => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const [additional, setAdditional] = useState<{
    id: string;
    credits: CreatorCredit[];
  }>();
  const { id, type, credits: baseCredits } = title;
  useEffect(() => {
    if (type !== "Anime" && type !== "Manga") return;
    const controller = new AbortController();
    void loadAdditionalCredits(
      { id, type, credits: baseCredits },
      controller.signal,
    )
      .then((credits) => {
        if (!controller.signal.aborted) setAdditional({ id, credits });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [id, type, baseCredits]);

  const credits = mergeCreatorCredits([
    ...(title.credits ?? []),
    ...(additional?.id === id ? additional.credits : []),
  ]);
  const creditedNames = new Set(credits.map(({ name }) => name));
  const hasUnlinkedCredits =
    title.creator &&
    !creditedNames.has(title.creator) &&
    [...creditedNames].join(", ") !== title.creator &&
    !title.creator.split(", ").every((name) => creditedNames.has(name));
  if (!credits.length && !title.creator) return null;
  return (
    <View style={styles.credits}>
      {hasUnlinkedCredits ? (
        <Text style={styles.role}>
          {CREATOR_ROLE[type]} · {title.creator}
        </Text>
      ) : null}
      {credits.map((credit) => {
        const roles =
          credit.roles.length > 1
            ? credit.roles.filter((role) => role !== "Author")
            : credit.roles;
        return (
          <Pressable
            key={`${credit.source}:${credit.id}`}
            style={({ pressed }) => [styles.credit, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Browse works by ${credit.name}, ${roles.join(" and ")}`}
            onPress={() => onCreator({ ...credit, roles })}
          >
            <View style={styles.copy}>
              <Text style={styles.name}>{credit.name}</Text>
              <Text style={styles.role}>{roles.join(" · ")}</Text>
            </View>
            <Icon name="chevronRight" size={16} color={palette.violetText} />
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles((palette) => ({
  credits: { gap: SPACING.xs },
  credit: {
    minHeight: 44,
    paddingVertical: SPACING.xs,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  copy: { flex: 1 },
  name: { color: palette.violetText, fontSize: FONT_SIZES.body },
  role: { color: palette.muted, fontSize: FONT_SIZES.label },
  pressed: { opacity: 0.75 },
}));
