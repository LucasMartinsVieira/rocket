import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  BackHandler,
  ImageBackground,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon, MEDIA_TYPE_ICONS } from "../../components/Icon";
import { SetupButton } from "../../components/SetupButton";
import { MEDIA_TYPES, type MediaType } from "../../model";
import type { SetupStep } from "../../repositories/setupRepository";
import { usePalette } from "../../themeContext";
import { AppearanceScreen } from "../AppearanceScreen";
import { ProviderIntegrationsScreen } from "../ProviderIntegrationsScreen";
import { useStyles } from "./styles";

const steps = ["welcome", "preferences", "title"] as const;
const highlights = [
  [
    "library",
    "One library",
    "Save anime, manga, movies, TV shows, books and games.",
  ],
  [
    "circleCheck",
    "Track your status",
    "Mark titles as Planned, In Progress or Completed.",
  ],
  [
    "lock",
    "Private by default",
    "Your library stays on this device and works offline.",
  ],
] as const;

const actions: Record<MediaType, string> = {
  Anime: "Add an anime",
  Manga: "Add a manga",
  Movie: "Add a movie",
  "TV Show": "Add a TV show",
  Book: "Add a book",
  Game: "Add a game",
};

function Welcome() {
  const s = useStyles();
  const palette = usePalette();
  return (
    <>
      <Text style={s.title} accessibilityRole="header">
        Welcome to Rocket
      </Text>
      <Text style={s.lead}>
        A personal library for everything you watch, read and play.
      </Text>
      <View style={s.highlights}>
        {highlights.map(([icon, title, description]) => (
          <View key={icon} style={s.row}>
            <View style={s.symbol}>
              <Icon name={icon} color={palette.violetText} size={23} />
            </View>
            <View style={s.fill}>
              <Text style={s.label}>{title}</Text>
              <Text style={s.detail}>{description}</Text>
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

function Preferences() {
  const s = useStyles();
  return (
    <>
      <Text style={s.title} accessibilityRole="header">
        Make Rocket yours
      </Text>
      <Text style={s.lead}>You can change these in Settings anytime.</Text>
      <Text style={s.heading} accessibilityRole="header">
        Appearance
      </Text>
      <AppearanceScreen setup />
      <View style={s.section}>
        <ProviderIntegrationsScreen setup />
      </View>
    </>
  );
}

export function FirstTitle({
  type,
  select,
}: {
  type: MediaType | null;
  select: (type: MediaType) => void;
}) {
  const s = useStyles();
  const palette = usePalette();
  return (
    <>
      <Text style={s.title} accessibilityRole="header">
        What would you like to add first?
      </Text>
      <Text style={s.lead}>Pick a media type to start your first title.</Text>
      <View
        style={s.grid}
        accessibilityRole="radiogroup"
        accessibilityLabel="Media type"
      >
        {MEDIA_TYPES.map((media) => {
          const checked = media === type;
          return (
            <Pressable
              key={media}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              accessibilityLabel={media}
              onPress={() => select(media)}
              style={({ pressed }) => [
                s.tile,
                checked && s.selected,
                pressed && s.dim,
              ]}
            >
              <View style={s.tileTop}>
                <Icon
                  name={MEDIA_TYPE_ICONS[media]}
                  size={26}
                  color={checked ? palette.violetText : palette.ink}
                />
                <View style={[s.radio, checked && s.checked]}>
                  {checked && (
                    <Icon name="check" size={15} color={palette.onAccent} />
                  )}
                </View>
              </View>
              <Text style={[s.label, checked && s.purple]}>{media}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[s.row, s.section]}>
        <Icon name="search" size={18} color={palette.muted} />
        <Text style={[s.fill, s.detail]}>
          Next, type the title yourself or use{" "}
          <Text style={s.label}>Lookup &amp; import</Text> to fill in the
          details.
        </Text>
      </View>
    </>
  );
}

type Props = {
  step: SetupStep;
  onNavigate: (step: SetupStep | null, type?: MediaType) => Promise<void>;
  onRestore: () => void;
  onExit?: () => void;
};

export function SetupScreen({ step, onNavigate, onRestore, onExit }: Props) {
  const s = useStyles();
  const palette = usePalette();
  const [type, setType] = useState<MediaType | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "failed">("idle");
  const busy = status === "saving";
  const pending = useRef(false);
  const welcome = step === "welcome";
  const last = step === "title";

  async function go(next: SetupStep | null, media?: MediaType) {
    if (pending.current) return;
    pending.current = true;
    setStatus("saving");
    try {
      await onNavigate(next, media);
      setStatus("idle");
    } catch {
      setStatus("failed");
    } finally {
      pending.current = false;
    }
  }
  function back() {
    if (pending.current) return true;
    if (welcome) {
      onExit?.();
      return !!onExit;
    }
    void go(last ? "preferences" : "welcome");
    return true;
  }
  const hardwareBack = useEffectEvent(back);
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () =>
      hardwareBack(),
    );
    return () => subscription.remove();
  }, []);

  const bar = (
    <View style={s.bar}>
      {!welcome || onExit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={welcome ? "Back to settings" : "Previous step"}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={back}
          style={({ pressed }) => [
            s.touch,
            welcome && s.overlay,
            pressed && s.dim,
          ]}
        >
          <Icon name="arrowLeft" color={palette.violetText} size={24} />
        </Pressable>
      ) : (
        <View />
      )}
      {!last && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => void go(null)}
          style={({ pressed }) => [
            s.touch,
            welcome && s.overlay,
            pressed && s.dim,
          ]}
        >
          <Text style={[s.label, s.purple]}>Skip</Text>
        </Pressable>
      )}
    </View>
  );
  return (
    <SafeAreaView style={s.screen} edges={["top", "bottom", "left", "right"]}>
      <ScrollView key={step} contentContainerStyle={s.content}>
        {welcome ? (
          <ImageBackground
            source={require("../../../assets/welcome.jpg")}
            style={s.hero}
          >
            {bar}
          </ImageBackground>
        ) : (
          bar
        )}
        <View style={s.body}>
          {welcome ? (
            <Welcome />
          ) : last ? (
            <FirstTitle type={type} select={setType} />
          ) : (
            <Preferences />
          )}
        </View>
        <View style={s.footer}>
          <View
            style={s.dots}
            accessible
            accessibilityLabel={`Step ${steps.indexOf(step) + 1} of 3`}
          >
            {steps.map((name) => (
              <View key={name} style={[s.dot, name === step && s.current]} />
            ))}
          </View>
          {last ? (
            <>
              <SetupButton
                icon="plus"
                label={type ? actions[type] : "Add a title"}
                disabled={busy || !type}
                onPress={() => {
                  if (type) void go(null, type);
                }}
              />
              <SetupButton
                secondary
                label="Open library"
                disabled={busy}
                onPress={() => void go(null)}
              />
            </>
          ) : (
            <>
              <SetupButton
                label={welcome ? "Get started" : "Continue"}
                disabled={busy}
                onPress={() => void go(welcome ? "preferences" : "title")}
              />
              {welcome && (
                <SetupButton
                  secondary
                  icon="archiveRestore"
                  label="Restore from backup"
                  disabled={busy}
                  onPress={onRestore}
                />
              )}
            </>
          )}
        </View>
      </ScrollView>
      {status !== "idle" && (
        <Text
          accessibilityRole={busy ? "progressbar" : "alert"}
          accessibilityLiveRegion="polite"
          accessibilityState={{ busy }}
          style={[s.feedback, !busy && s.error]}
        >
          {busy ? "Saving…" : "Couldn’t save setup progress. Try again."}
        </Text>
      )}
    </SafeAreaView>
  );
}
