import test from "node:test";
import assert from "node:assert/strict";
import {
  STORAGE_KEY, SESSION_IDLE_MS, alternatives, defaultData, deletePlan, exerciseLibrary, exerciseTotals,
  isAppData, loadData, migrate, newWorkout, patchSets, restoreDefaults, saveData, savePlan, sessionSuggestion,
  stagnation, suggest, switchWorkout, tickSession, trainingBalance, workoutPlans,
} from "../src/lib/gym.ts";

const definition = { id: "lat-pulldown", name: "Lat Pulldown", sets: 3, min: 8, max: 12, step: 2.5 };
const set = (w, r, done = true, rir) => ({ w, r, done, rir });
const log = (reps, weight = "57.5", rir) => ({
  ...definition, position: 1, sets: reps.map(r => set(weight, String(r), r > 0, rir)),
});
const at = Date.parse("2026-11-30T12:00:00Z");
const session = (daysAgo, exercise = log([10, 10, 9])) => ({
  id: String(daysAgo), day: "wed", date: new Date(at - daysAgo * 86400000).toISOString(),
  durationSec: 156000, exercises: [exercise],
});

test("legacy profile, history, preferences, active log and storage key survive a round trip", () => {
  const { programmeAccepted, ...legacy } = defaultData();
  legacy.sessions = [session(1)];
  legacy.body = [{ date: "2026-11-29", weight: 78, waist: 81 }];
  legacy.restDefault = 120;
  legacy.customProgram = { wed: [definition] };
  legacy.active = newWorkout("wed", legacy.sessions, false, [definition]);
  legacy.active.restEnd = at + 75000;
  const storage = new Map([[STORAGE_KEY, JSON.stringify(legacy)]]);
  globalThis.localStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) };
  assert.ok(isAppData(legacy));
  const loaded = loadData();
  assert.equal(loaded.programmeAccepted, false);
  assert.equal(workoutPlans(loaded).mon.exercises[1].id, "incline-chest-press");
  assert.deepEqual(loaded.sessions, JSON.parse(JSON.stringify(legacy.sessions)));
  assert.deepEqual(loaded.body, legacy.body);
  assert.equal(loaded.active.restEnd, at + 75000);
  const optedIn = { ...loaded, programmeAccepted: true, preferredAlternatives: { "low-row": "cable-row" } };
  saveData(optedIn);
  assert.deepEqual(loadData(), JSON.parse(JSON.stringify(optedIn)));
  assert.equal(workoutPlans(optedIn).mon.exercises[1].id, "low-row");
  assert.equal(workoutPlans(optedIn).wed.exercises[0].id, definition.id);
});

test("malformed backup shapes cannot replace local data", () => {
  assert.equal(isAppData({ ...defaultData(), sessions: [null] }), false);
  assert.equal(isAppData({ ...defaultData(), customProgram: { wed: [null] } }), false);
  assert.equal(migrate({ ...defaultData(), programmeAccepted: undefined }).programmeAccepted, false);
});

test("workout edits, duplicates, deletion and default restore preserve historical results", () => {
  const old = { ...defaultData(), sessions: [session(1)] };
  const renamed = savePlan(old, "wed", "Heavy day", [definition]);
  const copied = savePlan(renamed, "copy", "Heavy day copy", workoutPlans(renamed).wed.exercises);
  const deleted = deletePlan(copied, "wed");
  assert.equal(workoutPlans(deleted).wed, undefined);
  assert.equal(workoutPlans(deleted).copy.title, "Heavy day copy");
  assert.deepEqual(deleted.sessions[0].exercises, old.sessions[0].exercises);
  assert.equal(deleted.sessions[0].workoutName, "Workout B");
  const restored = restoreDefaults(deleted);
  assert.equal(workoutPlans(restored).wed.title, "Workout B");
  assert.ok(workoutPlans(restored).copy);
});

test("library keeps old IDs and custom exercises independently of plan deletion", () => {
  const custom = { ...definition, id: "custom-test", name: "Custom pull" };
  const data = deletePlan(savePlan(defaultData(), "custom", "Extra", [custom]), "custom");
  const library = exerciseLibrary(data);
  assert.ok(library.some(item => item.id === "reverse-pec-deck"));
  assert.ok(library.some(item => item.id === custom.id));
  assert.equal(alternatives("low-row", library)[0].id, "t-bar-row");
  assert.ok(!alternatives("low-row", library).some(item => item.id === "lat-pulldown"));
});

test("switching plans preserves completed sets and independent replacement starting weights", () => {
  const history = [session(1)];
  const active = newWorkout("wed", history, false, [definition]);
  active.exercises[0].sets[0] = set("57.5", "10");
  active.restEnd = at + 75000;
  const next = newWorkout("mon", history, false, [{ ...definition, id: "cable-row" }]);
  const switched = switchWorkout(active, next);
  assert.deepEqual(switched.exercises[0], active.exercises[0]);
  assert.equal(switched.exercises[1].sets[0].w, "");
  assert.equal(switched.restEnd, active.restEnd);
  assert.ok(switched.exercises[1].sets.every(item => !item.done && item.r === ""));
});

test("repeated autofill preserves completed sets, manual overrides and restored flags", () => {
  const initial = [set("20", "", false), set("20", "", false), set("20", "10"), set("20", "", false)];
  const overridden = patchSets(initial, 1, { w: "17.5" });
  const firstEdit = patchSets(overridden, 0, { w: "22.5" });
  const restored = JSON.parse(JSON.stringify(firstEdit));
  const updated = patchSets(restored, 0, { w: "25" });
  assert.deepEqual(updated.map(item => item.w), ["25", "17.5", "20", "25"]);
  assert.deepEqual(updated.map(item => item.done), [false, false, true, false]);
});

test("progression targets one additional rep and respects incomplete sets and RIR", () => {
  assert.deepEqual(suggest(definition, log([10, 10, 9])).targets, [10, 10, 10]);
  assert.equal(suggest(definition, log([12, 12, 0])).kind, "hold");
  assert.equal(suggest(definition, log([12, 12, 12], "Infinity")).weight, null);
  assert.equal(suggest(definition, log([12, 12, 12], "57.5", 0)).kind, "hold");
  const increase = suggest(definition, log([12, 12, 12]));
  assert.equal(increase.weight, 60);
  assert.deepEqual(increase.targets, [8, 8, 8]);
  assert.equal(sessionSuggestion(definition, [session(1, log([12, 12, 12])), session(2, log([7, 8, 8]))]).kind, "hold");
});

test("plateau requires steady reps across comparable sessions", () => {
  const plateau = [session(1), session(2), session(3)];
  assert.equal(stagnation(plateau, definition.id), true);
  for (const changed of [
    log([10, 9, 9]), log([10, 10, 0]), log([10, 10, 9], "60"),
    log([10, 10, 9], "57.5", 2), { ...log([10, 10, 9]), position: 0 },
    { ...log([10, 10, 9]), plannedSets: 4 },
  ]) assert.equal(stagnation([session(1, changed), ...plateau.slice(1)], definition.id), false);
});

test("session timing ignores paused, suspended and abandoned time", () => {
  const fresh = { ...newWorkout("wed", [], false), startedAt: at, lastActivity: at };
  const running = tickSession(fresh, at, at + 1000);
  assert.equal(running.elapsedSec, 1);
  assert.equal(tickSession(running, at, at + 60000), running);
  assert.equal(tickSession(running, at + SESSION_IDLE_MS, at + SESSION_IDLE_MS + 1000), running);
  const paused = { ...running, paused: true };
  assert.equal(tickSession(paused, at + 1000, at + 2000), paused);
});

test("weekly balance distinguishes direct work from secondary work and future sessions", () => {
  const data = { ...defaultData(), sessions: [session(1), session(8), session(-1)] };
  const balance = trainingBalance(data, at);
  assert.equal(balance.frequency, 1);
  assert.equal(balance.rows.Back.direct, 3);
  assert.equal(balance.rows.Biceps.secondary, 3);
  assert.ok(balance.rows.Back.planned >= 3);
  assert.equal(exerciseTotals([session(1)], definition.id).volume, 57.5 * 29);
});
