import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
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
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { Action, ActivitySheet } from "../../components/ActivityControls";
import { Icon } from "../../components/Icon";
import { Cover } from "../../components/MediaUI";
import { useFormStyles } from "../../components/shared/form.styles";
import { useLayoutStyles } from "../../components/shared/layout.styles";
import type { CustomList, MediaEntry } from "../../model";
import { usePalette } from "../../themeContext";
import { useReorderStyles } from "./reorder.styles";

type Move = { from: number; to: number };
type Drag = Move & { grabOffset: number; y: number };

function clamp(value: number, min: number, max: number) {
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
  const listRef = useRef<FlatList<MediaEntry>>(null);
  const viewport = useRef({ height: 0, offset: 0 });
  const active = useRef<Drag | null>(null);
  const frame = useRef<number | null>(null);
  const [preview, setPreview] = useState<Move | null>(null);
  const top = useSharedValue(0);
  const liftedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: top.value }],
  }));
  const scroll = useMemo(() => Gesture.Native(), []);
  const stop = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    active.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const pan = useMemo(() => {
    function project(drag: Drag, y: number) {
      drag.y = y;
      const { offset, height: visible } = viewport.current;
      const target = y - drag.grabOffset;
      // A partially visible row can start above or below the viewport.
      // Do not move it to a new slot just because it was picked up.
      const start = drag.from * height - offset;
      const local =
        visible >= height
          ? clamp(target, Math.min(0, start), Math.max(visible - height, start))
          : target;
      const rowTop = clamp(offset + local, 0, (count - 1) * height);
      top.value = rowTop - offset;
      const to = Math.round(rowTop / height);
      if (to !== drag.to) {
        drag.to = to;
        setPreview({ from: drag.from, to });
      }
    }

    // Ramp the speed up near either edge. Recompute the drop position even
    // while the finger is stationary and only the list is moving.
    let lastTime = 0;
    function scrollEdge(time: number) {
      frame.current = null;
      const drag = active.current;
      const view = viewport.current;
      if (!drag || !view.height) return;
      const edge = Math.min(64, view.height / 4);
      const distance =
        drag.y < edge
          ? drag.y - edge
          : Math.max(0, drag.y - view.height + edge);
      const speed = clamp(distance / edge, -1, 1);
      const elapsed = lastTime ? Math.min(32, time - lastTime) : 16;
      lastTime = time;
      const max = count * height - view.height;
      const offset = clamp(view.offset + elapsed * speed * 0.6, 0, max);
      if (offset === view.offset) return;
      view.offset = offset;
      listRef.current?.scrollToOffset({ offset, animated: false });
      project(drag, drag.y);
      frame.current = requestAnimationFrame(scrollEdge);
    }

    return Gesture.Pan()
      .enabled(!disabled)
      .maxPointers(1)
      .activateAfterLongPress(250)
      .blocksExternalGesture(scroll)
      .runOnJS(true)
      .onStart(({ y }) => {
        const point = viewport.current.offset + y;
        const from = Math.floor(point / height);
        if (from < 0 || from >= count) return;
        active.current = {
          from,
          to: from,
          grabOffset: point - from * height,
          y,
        };
        top.value = from * height - viewport.current.offset;
        setPreview({ from, to: from });
      })
      .onUpdate(({ y }) => {
        if (!active.current) return;
        project(active.current, y);
        if (frame.current === null) {
          lastTime = 0;
          frame.current = requestAnimationFrame(scrollEdge);
        }
      })
      .onEnd(({ y }, success) => {
        const drag = active.current;
        if (!drag || !success) return;
        project(drag, y);
        if (drag.from !== drag.to) onDrop({ from: drag.from, to: drag.to });
      })
      .onFinalize(() => {
        stop();
        setPreview(null);
      });
  }, [count, disabled, height, onDrop, scroll, stop, top]);

  const reveal = (index: number) => {
    const { offset, height: visible } = viewport.current;
    if (index * height < offset || (index + 1) * height > offset + visible) {
      listRef.current?.scrollToIndex({
        index,
        viewPosition: 0.5,
        animated: false,
      });
    }
  };
  return {
    listRef,
    viewport,
    active,
    preview,
    pan,
    scroll,
    liftedStyle,
    reveal,
  };
}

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
  const { preview } = drag;
  const rows = preview ? moved(items, preview) : items;
  const changed = items.some((item, i) => item.id !== entries[i]?.id);
  const locked = saving || !!preview || !!position;
  const canSave = changed && !locked;
  const canUndo = history.length > 0 && !locked;
  const undo = () => {
    if (!canUndo || writing.current || drag.active.current) return;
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
    if (!canSave || writing.current || drag.active.current) return;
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

  const row = (item: MediaEntry, index: number, lifted = false) => {
    const activeRank = lifted || (!preview && index === lastMoved);
    const metadata =
      [item.releaseYear, item.creator].filter(Boolean).join(" · ") || item.type;
    const choose = () => {
      if (!locked && !drag.active.current && !writing.current) {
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
          text: `Position ${index + 1} of ${count}, ${metadata}`,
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
          if (locked) return;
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
          (lifted || pressed) && styles.highlight,
        ]}
      >
        <View style={[styles.rank, activeRank && styles.activeRank]}>
          <Text style={[styles.number, activeRank && styles.activeNumber]}>
            {index + 1}
          </Text>
        </View>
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
            {metadata}
          </Text>
        </View>
        <Icon
          name="grip"
          size={21}
          color={lifted ? palette.violetText : palette.quiet}
        />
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
            <GestureDetector gesture={drag.pan}>
              <View
                style={styles.viewport}
                collapsable={false}
                onLayout={({ nativeEvent }) => {
                  drag.viewport.current.height = nativeEvent.layout.height;
                }}
              >
                <GestureDetector gesture={drag.scroll}>
                  <FlatList
                    ref={drag.listRef}
                    windowSize={7}
                    data={rows}
                    keyExtractor={(item) => item.id}
                    getItemLayout={(_, index) => ({
                      length: height,
                      offset: index * height,
                      index,
                    })}
                    bounces={false}
                    scrollEventThrottle={16}
                    onScroll={({ nativeEvent }) => {
                      if (!drag.active.current)
                        drag.viewport.current.offset =
                          nativeEvent.contentOffset.y;
                    }}
                    renderItem={({ item, index }) =>
                      index === preview?.to ? (
                        <View style={[styles.slot, { height }]} />
                      ) : (
                        row(item, index)
                      )
                    }
                  />
                </GestureDetector>
                {preview ? (
                  <Animated.View
                    pointerEvents="none"
                    style={[styles.lifted, drag.liftedStyle]}
                  >
                    {row(items[preview.from], preview.to, true)}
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
