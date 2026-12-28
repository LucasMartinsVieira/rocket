import {
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type FlatList,
  Keyboard,
  Modal,
  Pressable,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";
import { Action, ActivitySheet } from "../../components/ActivityControls";
import { Icon } from "../../components/Icon";
import { Cover } from "../../components/MediaUI";
import { useFormStyles } from "../../components/shared/form.styles";
import { useLayoutStyles } from "../../components/shared/layout.styles";
import type { CustomList, MediaEntry } from "../../model";
import { usePalette } from "../../themeContext";
import { useReorderStyles } from "./reorder.styles";

type Move = { from: number; to: number };
type DragPreview = Move & { id: number; visible: boolean };
type DragPhase =
  | { kind: "picked"; id: number; index: number }
  | { kind: "finished"; id: number };

function clamp(value: number, min: number, max: number) {
  "worklet";
  return Math.max(min, Math.min(max, value));
}

function moved(items: MediaEntry[], { from, to }: Move) {
  if (from === to) return items;
  const next = items.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

// Keep the gesture and the lifted cover outside the virtualized rows. They
// stay mounted even when the starting row scrolls out of the render window.
function useReorderDrag(
  count: number,
  height: number,
  disabled: boolean,
  onDrop: (move: Move) => void,
) {
  const listRef = useAnimatedRef<FlatList<MediaEntry>>();
  const viewportHeight = useSharedValue(0);
  const offset = useSharedValue(0);
  const finger = useSharedValue<{ y: number; grabOffset: number } | null>(null);
  const frame = useSharedValue<number | null>(null);
  const nextId = useSharedValue(0);
  const range = useSharedValue<DragPreview | null>(null);
  const [phase, setPhase] = useState<DragPhase | null>(null);
  const top = useSharedValue(0);
  const liftedStyle = useAnimatedStyle(() => ({
    opacity: range.value?.visible ? 1 : 0,
    transform: [{ translateY: top.value }],
  }));
  const scroll = useMemo(() => Gesture.Native(), []);
  const onScroll = useAnimatedScrollHandler((event) => {
    if (!finger.value) offset.value = event.contentOffset.y;
  });
  const stop = useCallback(() => {
    "worklet";
    if (frame.value !== null) cancelAnimationFrame(frame.value);
    frame.value = null;
    finger.value = null;
  }, [frame, finger]);
  useEffect(() => () => scheduleOnUI(stop), [stop]);
  const finish = useCallback(
    (id: number, move: Move | null) => {
      if (move) onDrop(move);
      setPhase({ kind: "finished", id });
    },
    [onDrop],
  );
  useLayoutEffect(() => {
    if (!phase) return;
    scheduleOnUI(() => {
      "worklet";
      const drag = range.value;
      if (drag?.id !== phase.id) return;
      // The overlay is mounted before hiding the source. Release the lock
      // only after React has removed this drag's overlay and committed its order.
      if (phase.kind === "finished") range.value = null;
      else if (finger.value) range.value = { ...drag, visible: true };
    });
  }, [finger, phase, range]);

  const pan = useMemo(() => {
    function project(y: number, grabOffset: number, drag: DragPreview) {
      "worklet";
      const { from, to } = drag;
      const visible = viewportHeight.value;
      const scrollY = offset.value;
      const target = y - grabOffset;
      // A partially visible row can start above or below the viewport.
      // Do not move it to a new slot just because it was picked up.
      const start = from * height - scrollY;
      const local =
        visible >= height
          ? clamp(target, Math.min(0, start), Math.max(visible - height, start))
          : target;
      const rowTop = clamp(scrollY + local, 0, (count - 1) * height);
      top.value = rowTop - scrollY;
      const destination = Math.round(rowTop / height);
      if (destination !== to) range.value = { ...drag, to: destination };
    }

    // Ramp the speed up near either edge. Recompute the drop position even
    // while the finger is stationary and only the list is moving.
    function scrollEdge(elapsed: number) {
      "worklet";
      const point = finger.value;
      const move = range.value;
      const visible = viewportHeight.value;
      if (!point || !move || !visible) return false;
      const edge = Math.min(64, visible / 4);
      const distance =
        point.y < edge ? point.y - edge : Math.max(0, point.y - visible + edge);
      const speed = clamp(distance / edge, -1, 1);
      const max = count * height - visible;
      const next = clamp(offset.value + elapsed * speed * 0.6, 0, max);
      if (next === offset.value) return false;
      offset.value = next;
      scrollTo(listRef, 0, next, false);
      project(point.y, point.grabOffset, move);
      return true;
    }

    function tick(time: number, previous?: number) {
      "worklet";
      const elapsed =
        previous === undefined ? 16 : Math.min(32, time - previous);
      frame.value = scrollEdge(elapsed)
        ? requestAnimationFrame((next) => tick(next, time))
        : null;
    }

    return Gesture.Pan()
      .enabled(!disabled)
      .maxPointers(1)
      .activateAfterLongPress(250)
      .blocksExternalGesture(scroll)
      .onStart(({ y }) => {
        "worklet";
        if (range.value) return;
        const point = offset.value + y;
        const from = Math.floor(point / height);
        if (from < 0 || from >= count) return;
        const id = nextId.value + 1;
        nextId.value = id;
        finger.value = { grabOffset: point - from * height, y };
        top.value = from * height - offset.value;
        range.value = { id, from, to: from, visible: false };
        scheduleOnRN(setPhase, { kind: "picked", id, index: from });
      })
      .onUpdate(({ y }) => {
        "worklet";
        const point = finger.value;
        const move = range.value;
        if (!point || !move) return;
        finger.value = { ...point, y };
        project(y, point.grabOffset, move);
        if (frame.value === null) frame.value = requestAnimationFrame(tick);
      })
      .onFinalize(({ y }, success) => {
        "worklet";
        const point = finger.value;
        const current = range.value;
        if (!point || !current) return;
        if (success) project(y, point.grabOffset, current);
        const drop = range.value;
        stop();
        if (success && drop && drop.from !== drop.to) {
          // Keep the preview in place until React commits the reordered rows.
          top.value = drop.to * height - offset.value;
          scheduleOnRN(finish, drop.id, { from: drop.from, to: drop.to });
        } else {
          // Restore the rows and hide the lifted copy in the same UI update.
          range.value = { ...current, visible: false };
          scheduleOnRN(finish, current.id, null);
        }
      });
  }, [
    count,
    disabled,
    height,
    finish,
    scroll,
    stop,
    top,
    viewportHeight,
    offset,
    nextId,
    range,
    finger,
    frame,
    listRef,
  ]);

  const reveal = useCallback(
    (index: number) => {
      scheduleOnUI(() => {
        "worklet";
        const visible = viewportHeight.value;
        const start = index * height;
        if (start < offset.value || start + height > offset.value + visible) {
          const center = start + (height - visible) / 2;
          scrollTo(
            listRef,
            0,
            clamp(center, 0, count * height - visible),
            false,
          );
        }
      });
    },
    [count, height, listRef, offset, viewportHeight],
  );
  return {
    listRef,
    viewportHeight,
    picked: phase?.kind === "picked" ? phase.index : null,
    range,
    onScroll,
    pan,
    scroll,
    liftedStyle,
    reveal,
  };
}

function ReorderRowPosition({
  index,
  height,
  dragging,
  range,
  children,
}: {
  index: number;
  height: number;
  dragging: boolean;
  range: SharedValue<DragPreview | null>;
  children: ReactNode;
}) {
  const styles = useReorderStyles();
  // Only rows whose visual slot changes need to update native styles.
  const shift = useDerivedValue(() => {
    const move = dragging ? range.value : null;
    if (!move?.visible) return 0;
    if (move.from === index) return null;
    if (move.from < index && index <= move.to) return -height;
    if (move.to <= index && index < move.from) return height;
    return 0;
  });
  const motion = useAnimatedStyle(() => ({
    opacity: shift.value === null ? 0 : 1,
    transform: [{ translateY: shift.value ?? 0 }],
  }));
  return (
    <Animated.View style={[styles.content, motion]}>{children}</Animated.View>
  );
}

function Rank({
  index,
  width,
  dragging,
  range,
  highlighted,
}: {
  index: number;
  width: number;
  dragging: boolean;
  range: SharedValue<DragPreview | null>;
  highlighted: boolean;
}) {
  const styles = useReorderStyles();
  const palette = usePalette();
  const { accentSurface, surface, onAccent, violetText } = palette;
  const selected = useDerivedValue(() => {
    const move = dragging ? range.value : null;
    return move?.visible ? move.to === index : highlighted;
  });
  const rank = useAnimatedStyle(() => ({
    backgroundColor: selected.value ? accentSurface : surface,
  }));
  const label = useAnimatedStyle(() => ({
    color: selected.value ? onAccent : violetText,
  }));
  return (
    <Animated.View style={[styles.rank, { width }, rank]}>
      <Animated.Text style={[styles.number, label]}>{index + 1}</Animated.Text>
    </Animated.View>
  );
}

function titleMetadata(item: MediaEntry) {
  return (
    [item.releaseYear, item.creator].filter(Boolean).join(" · ") || item.type
  );
}

const RowContent = memo(function RowContent({
  item,
  lifted = false,
}: {
  item: MediaEntry;
  lifted?: boolean;
}) {
  const styles = useReorderStyles();
  const palette = usePalette();
  return (
    <>
      <View style={styles.cover}>
        <Cover
          uri={item.coverUri}
          title={item.title}
          type={item.type}
          thumbnail
        />
      </View>
      <View style={styles.details}>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.metadata} numberOfLines={1}>
          {titleMetadata(item)}
        </Text>
      </View>
      <Icon
        name="grip"
        size={21}
        color={lifted ? palette.violetText : palette.quiet}
      />
    </>
  );
});

export function ReorderTitles({
  list,
  entries,
  onSave,
  onClose,
}: {
  list: CustomList;
  entries: MediaEntry[];
  onSave: (ids: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const styles = useReorderStyles();
  const layout = useLayoutStyles();
  const form = useFormStyles();
  const palette = usePalette();
  const reducedMotion = useReducedMotion();
  const { width, fontScale = 1 } = useWindowDimensions();
  const compact = width / fontScale < 305;
  // Allow two title lines and one metadata line at the user's text size.
  const height = Math.ceil(62 * Math.max(1, fontScale)) + 16;
  const [{ items, history, lastMoved }, setDraft] = useState<{
    items: MediaEntry[];
    history: Move[];
    lastMoved: number | null;
  }>({
    items: entries,
    history: [],
    lastMoved: null,
  });
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);
  const [error, setError] = useState("");
  const [position, setPosition] = useState<{
    index: number;
    input: string;
  } | null>(null);
  const count = items.length;
  const rankWidth = Math.max(
    30,
    Math.ceil(String(count).length * 9 * fontScale) + 8,
  );
  const move = useCallback(
    ({ from, to }: Move) => {
      if (writing.current || from === to || to < 0 || to >= count) return;
      setError("");
      setDraft((draft) => ({
        items: moved(draft.items, { from, to }),
        history: [...draft.history, { from, to }],
        lastMoved: to,
      }));
    },
    [count],
  );
  const drag = useReorderDrag(count, height, saving || !!position, move);
  const dragging = drag.picked !== null;
  const changed = items.some((item, i) => item.id !== entries[i]?.id);
  const locked = saving || dragging || !!position;
  const canSave = changed && !locked;
  const canUndo = history.length > 0 && !locked;
  const undo = () => {
    if (!canUndo || writing.current || drag.range.value) return;
    const last = history[history.length - 1];
    setDraft({
      items: moved(items, { from: last.to, to: last.from }),
      history: history.slice(0, -1),
      lastMoved: last.from,
    });
    setError("");
    drag.reveal(last.from);
  };
  const cancel = () => {
    if (!writing.current) onClose();
  };
  const save = async () => {
    if (!canSave || writing.current || drag.range.value) return;
    writing.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave(items.map((entry) => entry.id));
      onClose();
    } catch {
      setError(
        "Could not save the new order. Your changes are still here. Try again.",
      );
      writing.current = false;
      setSaving(false);
    }
  };

  const closePosition = () => {
    Keyboard.dismiss();
    setPosition(null);
  };
  const destination =
    position && /^\d+$/.test(position.input) ? Number(position.input) - 1 : -1;
  const valid = destination >= 0 && destination < count;
  const moveTo = (to: number) => {
    if (
      !position ||
      !Number.isInteger(to) ||
      to < 0 ||
      to >= count ||
      to === position.index
    )
      return;
    move({ from: position.index, to });
    closePosition();
    drag.reveal(to);
  };

  const row = (item: MediaEntry, index: number) => {
    const choose = () => {
      if (!locked && !writing.current && !drag.range.value) {
        setPosition({ index, input: String(index + 1) });
      }
    };
    return (
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel={`Reorder ${item.title}`}
        accessibilityHint="Double tap to choose a position"
        accessibilityValue={{
          min: 1,
          now: index + 1,
          max: count,
          text: `Position ${index + 1} of ${count}, ${titleMetadata(item)}`,
        }}
        accessibilityState={{ disabled: locked }}
        accessibilityActions={
          locked
            ? []
            : [
                { name: "activate", label: "Move to position" },
                ...(index > 0 ? [{ name: "decrement", label: "Move up" }] : []),
                ...(index < count - 1
                  ? [{ name: "increment", label: "Move down" }]
                  : []),
              ]
        }
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (locked || drag.range.value) return;
          if (actionName === "activate") choose();
          if (actionName !== "decrement" && actionName !== "increment") return;
          const to = index + (actionName === "decrement" ? -1 : 1);
          if (to < 0 || to >= count) return;
          move({ from: index, to });
          drag.reveal(to);
        }}
        disabled={locked}
        onPress={choose}
        style={({ pressed }) => [
          styles.row,
          { height },
          pressed && styles.highlight,
        ]}
      >
        {/* A view in a new slot must not inherit its old native preview style. */}
        <Rank
          key={`rank-${index}`}
          index={index}
          width={rankWidth}
          dragging={dragging}
          range={drag.range}
          highlighted={index === lastMoved}
        />
        <ReorderRowPosition
          key={`content-${index}`}
          index={index}
          height={height}
          dragging={dragging}
          range={drag.range}
        >
          <RowContent item={item} />
        </ReorderRowPosition>
      </Pressable>
    );
  };

  return (
    <Modal
      visible
      animationType={reducedMotion ? "none" : "slide"}
      onRequestClose={cancel}
    >
      <GestureHandlerRootView style={layout.fill}>
        <SafeAreaView style={layout.screen} edges={["top", "bottom"]}>
          <View style={styles.page}>
            <View style={styles.header}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel reordering"
                disabled={saving}
                accessibilityState={{ disabled: saving }}
                onPress={cancel}
                style={({ pressed }) => [
                  styles.action,
                  compact && styles.iconAction,
                  (pressed || saving) && styles.dim,
                ]}
              >
                {compact ? (
                  <Icon name="x" size={22} color={palette.ink} />
                ) : (
                  <Text style={styles.cancel}>Cancel</Text>
                )}
              </Pressable>
              <Text accessibilityRole="header" style={styles.heading}>
                Reorder titles
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save list order"
                accessibilityState={{ disabled: !canSave, busy: saving }}
                disabled={!canSave}
                onPress={save}
                style={({ pressed }) => [
                  styles.action,
                  styles.save,
                  compact && styles.iconAction,
                  !canSave && styles.inactive,
                  pressed && styles.dim,
                ]}
              >
                {compact ? (
                  <Icon
                    name={saving ? "clock" : "check"}
                    size={22}
                    color={canSave ? palette.onAccent : palette.quiet}
                  />
                ) : (
                  <Text style={[styles.saveLabel, !canSave && styles.muted]}>
                    {saving ? "Saving…" : "Save"}
                  </Text>
                )}
              </Pressable>
            </View>
            <View style={styles.context}>
              <Icon
                name={list.icon}
                color={palette.listAccents[list.accent]}
                size={18}
              />
              <Text style={styles.listName} numberOfLines={1}>
                {list.name}
              </Text>
              <Text style={styles.count}>{count} titles</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Undo last move"
                disabled={!canUndo}
                accessibilityState={{ disabled: !canUndo }}
                onPress={undo}
                style={({ pressed }) => [
                  styles.action,
                  styles.undo,
                  compact && styles.iconAction,
                  pressed && styles.dim,
                ]}
              >
                <Icon
                  name="undo"
                  size={17}
                  color={canUndo ? palette.violetText : palette.quiet}
                />
                {!compact ? (
                  <Text style={[styles.undoLabel, !canUndo && styles.muted]}>
                    Undo
                  </Text>
                ) : null}
              </Pressable>
            </View>
            <Text style={styles.hint}>
              Hold and drag, or tap a title to set its position.
            </Text>
            {error ? (
              <Text style={styles.error} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            <View style={styles.divider} />
            <GestureDetector gesture={drag.pan}>
              <View
                style={styles.viewport}
                collapsable={false}
                onLayout={({ nativeEvent }) => {
                  drag.viewportHeight.value = nativeEvent.layout.height;
                }}
              >
                <GestureDetector gesture={drag.scroll}>
                  <Animated.FlatList
                    ref={drag.listRef}
                    windowSize={7}
                    data={items}
                    keyExtractor={(item) => item.id}
                    getItemLayout={(_, index) => ({
                      length: height,
                      offset: index * height,
                      index,
                    })}
                    bounces={false}
                    removeClippedSubviews={false}
                    scrollEventThrottle={16}
                    onScroll={drag.onScroll}
                    renderItem={({ item, index }) => row(item, index)}
                  />
                </GestureDetector>
                {drag.picked !== null ? (
                  <Animated.View
                    pointerEvents="none"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={[
                      styles.lifted,
                      { height, marginLeft: rankWidth },
                      drag.liftedStyle,
                    ]}
                  >
                    <View
                      style={[styles.content, styles.highlight, { height }]}
                    >
                      <RowContent item={items[drag.picked]} lifted />
                    </View>
                  </Animated.View>
                ) : null}
              </View>
            </GestureDetector>
          </View>
          {position ? (
            <ActivitySheet
              title="Move to position"
              subtitle={items[position.index].title}
              onClose={closePosition}
              closeLabel="Cancel move"
            >
              <Text style={form.fieldLabel}>Position (1–{count})</Text>
              <View style={styles.inputRow}>
                <TextInput
                  accessibilityLabel={`Position from 1 to ${count}`}
                  autoFocus
                  selectTextOnFocus
                  keyboardType="number-pad"
                  returnKeyType="done"
                  value={position.input}
                  style={[form.input, layout.fill]}
                  onChangeText={(input) => setPosition({ ...position, input })}
                  onSubmitEditing={() => moveTo(destination)}
                />
                <Action
                  label="Move"
                  primary
                  disabled={!valid || destination === position.index}
                  onPress={() => moveTo(destination)}
                />
              </View>
              {position.input && !valid ? (
                <Text style={form.errorText} accessibilityRole="alert">
                  Enter a whole number from 1 to {count}.
                </Text>
              ) : null}
              <View style={styles.shortcuts}>
                <Action
                  label="Move to top"
                  disabled={position.index === 0}
                  onPress={() => moveTo(0)}
                />
                <Action
                  label="Move to bottom"
                  disabled={position.index === count - 1}
                  onPress={() => moveTo(count - 1)}
                />
              </View>
            </ActivitySheet>
          ) : null}
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}
