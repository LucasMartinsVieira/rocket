const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/catalog-module.cjs");
const { mount } = require("./helpers/native-ui.cjs");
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

function setup(granted = true, expoGo = false) {
  const pending = new Map();
  const calls = [];
  const alerts = [];
  const notifications = {
    AndroidImportance: { DEFAULT: 5, NONE: 0 },
    getNotificationChannelAsync: async () => ({ importance: 5 }),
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
  const api = load(
    "calendarNotifications.ts",
    {
      "./model": model,
      expo: { isRunningInExpoGo: () => expoGo },
      "expo-notifications": notifications,
      "react-native": {
        Platform: { OS: "android" },
        Alert: {
          alert: (...args) => {
            calls.push("alert");
            alerts.push(args);
          },
        },
      },
    },
    { __DEV__: false },
  );
  return { ...api, pending, calls, notifications, alerts };
}

test("Android Expo Go requests permission and schedules both alerts without channel APIs", async () => {
  const api = setup(false, true);
  let granted = false;
  api.notifications.setNotificationChannelAsync =
    api.notifications.getNotificationChannelAsync = async () => {
      throw new Error("Expo Go channel API unavailable");
    };
  api.notifications.getPermissionsAsync = async () => ({
    granted,
    canAskAgain: true,
  });
  api.notifications.requestPermissionsAsync = async () => {
    granted = true;
    return { granted };
  };
  assert.equal(await api.requestCalendarPermission(), true);
  assert.equal(
    await api.syncCalendarNotifications([plan], entries, "09:00"),
    "",
  );
  assert.equal(api.usesExpoGoFallbackChannel, true);
  assert.equal(api.pending.size, 2);
  for (const request of api.pending.values()) {
    assert.equal(request.trigger.channelId, undefined);
  }
  assert.deepEqual(api.calls, ["schedule", "schedule"]);
});

test("Expo Go permission failures keep alerts disabled and offer Android settings", async () => {
  const api = setup(false, true);
  api.notifications.requestPermissionsAsync = async () => {
    throw new Error("Permission unavailable");
  };
  assert.equal(await api.requestCalendarPermission(), false);
  const [title, message, buttons] = api.alerts[0];
  assert.equal(title, "Could not enable notifications");
  assert.match(message, /Try again/);
  assert.match(message, /Expo Go/);
  assert.equal(buttons[1].text, "Open settings");
  assert.match(await api.syncCalendarNotifications([plan], entries), /Expo Go/);
  assert.equal(api.pending.size, 0);
});

test("a failed Android channel lookup is retryable even with permission granted", async () => {
  const api = setup();
  assert.equal(api.usesExpoGoFallbackChannel, false);
  const lookup = api.notifications.getNotificationChannelAsync;
  api.notifications.getNotificationChannelAsync = async () => {
    throw new Error("Channel unavailable");
  };
  assert.equal(await api.requestCalendarPermission(), false);
  const [title, message] = api.alerts[0];
  assert.equal(title, "Could not enable notifications");
  assert.match(message, /Try again/);
  assert.doesNotMatch(message, /Expo Go/);
  api.notifications.getNotificationChannelAsync = lookup;
  assert.equal(await api.requestCalendarPermission(), true);
});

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

test("notification taps wait for library and editors, then navigate once", async () => {
  const api = setup();
  await api.syncCalendarNotifications([plan], entries, "09:00");
  const [summary, reminder] = api.pending.values();
  let response = {
    notification: { request: reminder },
    actionIdentifier: "open",
  };
  let cleared = 0;
  const opened = [];
  const hook = mount(
    "useCalendarNotifications.ts",
    "useCalendarNotifications",
    {
      ready: false,
      canNavigate: true,
      plans: [plan],
      entries,
      onOpen: (target) => opened.push(target),
    },
    {
      "expo-notifications": {
        DEFAULT_ACTION_IDENTIFIER: "open",
        useLastNotificationResponse: () => response,
        clearLastNotificationResponse: () => cleared++,
      },
      "./calendarNotifications": api,
      "./repositories/notificationRepository": {
        notificationRepository: {
          load: async () => ({ enabled: false, time: "09:00" }),
        },
      },
    },
    { AppState: { addEventListener: () => ({ remove() {} }) } },
  );
  hook.render();
  hook.render({ ready: true, canNavigate: false });
  assert.equal(opened.length, 0);
  hook.render({ canNavigate: true });
  hook.render();
  assert.equal(opened.length, 1);
  assert.equal(opened[0].mediaId, plan.mediaId);
  response = { ...response, notification: { request: summary } };
  hook.render();
  assert.equal(opened[1].day, plan.day);
  assert.equal(opened[1].mediaId, undefined);
  assert.equal(cleared, 2);
  hook.unmount();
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
  assert.equal(api.alerts[0][0], "Notifications are off");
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

test("a blocked Android calendar channel overrides app permission", async () => {
  const api = setup();
  api.notifications.getNotificationChannelAsync = async () => ({
    importance: 0,
  });
  assert.equal(await api.requestCalendarPermission(), false);
  assert.equal(api.alerts[0][0], "Notifications are off");
  assert.match(await api.syncCalendarNotifications([plan], entries), /blocked/);
  assert.equal(api.pending.size, 0);
});

test("summaries group only planned days, skip past times, and update independently of alerts", async () => {
  const api = setup();
  const anytime = { ...plan, id: "2", time: null, reminder: false };
  const plans = [plan, anytime, { ...anytime, id: "3", day: "2099-12-25" }];
  const afterNine = new Date(2099, 11, 23, 9, 1).getTime();
  const alerts = api.calendarAlerts(plans, entries, afterNine, "09:00");
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].mediaId, "a");
  assert.equal(alerts[1].title, "1 plan for today");
  assert.equal(alerts[1].day, "2099-12-25");
  await api.syncCalendarNotifications(plans, entries, "09:00");
  assert.equal(api.pending.size, 3);
  const [summary] = api.pending.values();
  assert.equal(summary.content.title, "2 plans for today");
  assert.equal(summary.content.body, "20:30 · Movie\nAnytime · Movie");
  assert.equal(api.calendarTarget(summary).day, plan.day);
  assert.equal(api.calendarTarget(summary).mediaId, undefined);
  await api.syncCalendarNotifications([plan], entries, "10:00");
  assert.equal(api.pending.size, 2);
  const changed = api.pending.get(summary.identifier);
  assert.equal(changed.trigger.date, new Date(2099, 11, 23, 10).getTime());
  assert.equal(changed.content.title, "1 plan for today");
  await api.syncCalendarNotifications([plan], entries);
  assert.equal(api.pending.size, 1);
  assert.equal(api.pending.has(summary.identifier), false);
  await api.syncCalendarNotifications([], entries, "09:00");
  assert.equal(api.pending.size, 0);
});

test("summary settings default to off and persist the chosen time when disabled", async () => {
  const values = new Map();
  const { notificationRepository: repo } = load(
    "repositories/notificationRepository.ts",
    {
      "../model": model,
      "expo-sqlite/kv-store": {
        __esModule: true,
        default: {
          getItem: async (key) => values.get(key) ?? null,
          setItem: async (key, value) => values.set(key, value),
        },
      },
    },
  );
  assert.deepEqual(
    { ...(await repo.load()) },
    { enabled: false, time: "09:00" },
  );
  for (const enabled of [true, false]) {
    await repo.save({ enabled, time: "07:15" });
    assert.deepEqual({ ...(await repo.load()) }, { enabled, time: "07:15" });
  }
});
