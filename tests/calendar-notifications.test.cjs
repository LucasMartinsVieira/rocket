const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/catalog-module.cjs");
const model = load("model.ts");

const entries = [{ id: "a", title: "Movie" }];
const plan = {
  id: "1",
  mediaId: "a",
  day: "2099-12-23",
  label: "Movie night",
  time: "20:30",
  reminder: true,
};

function setup(granted = true) {
  const pending = new Map();
  const calls = [];
  const notifications = {
    AndroidImportance: { DEFAULT: 5 },
    AndroidNotificationVisibility: { PRIVATE: 0 },
    IosAuthorizationStatus: { PROVISIONAL: 3 },
    SchedulableTriggerInputTypes: { DATE: "date" },
    setNotificationHandler() {},
    setNotificationChannelAsync: async () => calls.push("channel"),
    getPermissionsAsync: async () => ({ granted, canAskAgain: true }),
    requestPermissionsAsync: async () => {
      calls.push("request");
      return { granted };
    },
    getAllScheduledNotificationsAsync: async () => [...pending.values()],
    scheduleNotificationAsync: async (request) => {
      calls.push("schedule");
      pending.set(request.identifier, request);
    },
    cancelScheduledNotificationAsync: async (id) => {
      calls.push("cancel");
      pending.delete(id);
    },
  };
  const api = load("calendarNotifications.ts", {
    "./model": model,
    "expo-notifications": notifications,
    "react-native": {
      Platform: { OS: "android" },
      Alert: { alert: () => calls.push("alert") },
    },
  });
  return { ...api, pending, calls, notifications };
}

test("only explicit, future timed reminders schedule in local time", async () => {
  const {
    syncCalendarNotifications: sync,
    pending,
    calendarTarget,
    calls,
  } = setup();
  await sync(
    [
      { ...plan, reminder: false },
      { ...plan, day: "2001-01-01" },
      { ...plan, mediaId: "deleted" },
    ],
    entries,
  );
  assert.equal(pending.size, 0);
  await sync([plan], entries);
  await sync([plan], entries);
  assert.deepEqual(calls, ["channel", "schedule"]);
  const [request] = pending.values();
  assert.equal(request.trigger.date, new Date(2099, 11, 23, 20, 30).getTime());
  assert.equal(request.trigger.channelId, "calendar");
  assert.equal(request.content.body, "Movie night · Planned for 20:30");
  assert.deepEqual(
    { ...calendarTarget(request) },
    { day: plan.day, mediaId: plan.mediaId },
  );
  assert.equal(calendarTarget({ ...request, identifier: "other" }), null);
});

test("edits replace pending alerts, removal cancels only calendar alerts", async () => {
  const { syncCalendarNotifications: sync, pending } = setup();
  pending.set("other", { identifier: "other" });
  await Promise.all([
    sync([plan], entries),
    sync([{ ...plan, time: "21:00" }], [{ id: "a", title: "New title" }]),
  ]);
  const [, request] = pending.values();
  assert.equal(request.content.title, "New title");
  assert.match(request.content.body, /21:00/);
  await sync([plan], []);
  assert.deepEqual([...pending.keys()], ["other"]);
  await sync([plan], entries);
  await sync([], entries);
  assert.deepEqual([...pending.keys()], ["other"]);
});

test("automatic refresh never prompts and a denied request leaves reminders off", async () => {
  const api = setup(false);
  assert.match(await api.syncCalendarNotifications([plan], entries), /blocked/);
  assert.deepEqual(api.calls, []);
  assert.equal(await api.requestCalendarPermission(), false);
  assert.deepEqual(api.calls, ["channel", "request", "alert"]);
  assert.equal(api.pending.size, 0);
});

test("a failed schedule can be retried without blocking later changes", async () => {
  const api = setup();
  const schedule = api.notifications.scheduleNotificationAsync;
  api.notifications.scheduleNotificationAsync = async () => {
    throw new Error("Unavailable");
  };
  await assert.rejects(api.syncCalendarNotifications([plan], entries));
  api.notifications.scheduleNotificationAsync = schedule;
  await api.syncCalendarNotifications([plan], entries);
  assert.equal(api.pending.size, 1);
});
