import { type ReactNode, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import {
  type CatalogResult,
  type CreatorCredit,
  discoverySourceKey,
  mergeCreatorCredits,
} from "../../catalog";
import { loadAdditionalCredits } from "../../creatorWorks";
import { CREATOR_ROLE } from "../../model";
import { findCredits, rememberCredits } from "../../savedCredits";
import { usePalette } from "../../themeContext";
import { Icon } from "../Icon";
import { useStyles } from "./styles";

export function CreatorCredits({
  title,
  onCreator,
}: {
  title: CatalogResult;
  onCreator: (credit: CreatorCredit) => void;
}) {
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

  const key = discoverySourceKey(title);
  const extra = additional?.id === id ? additional.credits : undefined;
  const credits = useMemo(
    () => mergeCreatorCredits([...(baseCredits ?? []), ...(extra ?? [])]),
    [baseCredits, extra],
  );
  useEffect(() => {
    void rememberCredits(key, credits);
  }, [key, credits]);
  return (
    <CreditLinks
      creator={title.creator}
      credits={credits}
      onCreator={onCreator}
    >
      <Text style={styles.role}>
        {CREATOR_ROLE[type]} · {title.creator}
      </Text>
    </CreditLinks>
  );
}

export function SavedCreatorCredits({
  sourceKey,
  creator,
  children,
  onCreator,
}: {
  sourceKey: string;
  creator: string;
  children: ReactNode;
  onCreator: (credit: CreatorCredit) => void;
}) {
  const styles = useStyles();
  const palette = usePalette();
  const reducedMotion = useReducedMotion();
  const [credits, setCredits] = useState<CreatorCredit[]>([]);
  const [showProgress, setShowProgress] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void findCredits(sourceKey, signal, () => {
      timer = setTimeout(() => setShowProgress(true), 400);
    })
      .then((items) => {
        if (!signal.aborted && items.length) setCredits(items);
      })
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(timer);
        if (!signal.aborted) setShowProgress(false);
      });
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [sourceKey]);

  if (!credits.length) {
    if (!children) return null;
    return (
      <View style={styles.credit}>
        <View style={styles.copy}>{children}</View>
        <View style={styles.indicator}>
          {showProgress ? (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel="Looking up creators"
              accessibilityState={{ busy: true }}
            >
              {reducedMotion ? (
                <Icon name="clock" size={16} color={palette.quiet} />
              ) : (
                <ActivityIndicator size={16} color={palette.quiet} />
              )}
            </View>
          ) : null}
        </View>
      </View>
    );
  }
  return (
    <CreditLinks
      creator={creator}
      credits={credits}
      onCreator={onCreator}
      limit={2}
    >
      {children}
    </CreditLinks>
  );
}

export function CreditLinks({
  creator,
  credits,
  onCreator,
  children,
  limit,
}: {
  creator: string;
  credits: CreatorCredit[];
  onCreator: (credit: CreatorCredit) => void;
  children: ReactNode;
  limit?: number;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const [expanded, setExpanded] = useState(false);
  const visible = limit && !expanded ? credits.slice(0, limit) : credits;
  const creditedNames = new Set(credits.map(({ name }) => name));
  const hasUnlinkedCredits =
    creator &&
    !creditedNames.has(creator) &&
    [...creditedNames].join(", ") !== creator &&
    !creator.split(", ").every((name) => creditedNames.has(name));
  if (!credits.length && !creator) return null;
  return (
    <View style={styles.credits}>
      {hasUnlinkedCredits ? children : null}
      {visible.map((credit) => {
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
      {limit && credits.length > limit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          style={({ pressed }) => [styles.credit, pressed && styles.pressed]}
          onPress={() => setExpanded((value) => !value)}
        >
          <Text style={styles.lookup}>
            {expanded
              ? "Show fewer creators"
              : `View all ${credits.length} creators`}
          </Text>
          <Icon
            name={expanded ? "chevronUp" : "chevronDown"}
            size={16}
            color={palette.violetText}
          />
        </Pressable>
      ) : null}
    </View>
  );
}
