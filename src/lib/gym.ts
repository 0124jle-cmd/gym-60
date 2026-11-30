export type DayKey = string;

export interface ExerciseDef {
  id: string;
  name: string;
  sets: number;
  min: number;
  max: number;
  /** kg increment when progressing */
  step: number;
  rest?: number;
  primary?: string;
  secondary?: string[];
  equipment?: string;
  movement?: string;
}

const ex = (name: string, sets: number, min: number, max: number, step = 2.5): ExerciseDef => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  name,
  sets,
  min,
  max,
  step,
});

export const PROGRAM: Record<DayKey, { label: string; title: string; exercises: ExerciseDef[] }> = {
mon:{label:"A",title:"Workout A",exercises:[ex("Chest Press",3,8,12),ex("Low Row",3,8,12),ex("Leg Press",3,10,12,5),ex("Incline Chest Press",2,8,12),ex("Lateral Raises",3,12,20,1),ex("Seated Dips",3,10,15),ex("Cable Crunch",2,12,15)]},
wed:{label:"B",title:"Workout B",exercises:[ex("Hack Squat",3,8,12,5),ex("Lat Pulldown",3,8,12),ex("T-Bar Row",3,8,12),ex("Leg Curl",3,10,15),ex("Cable Rear Delt Fly",2,12,20),ex("Hammer Curls",3,10,12,1),ex("Calf Raises",3,12,20)]},
fri:{label:"C",title:"Workout C",exercises:[ex("Incline Chest Press",3,8,12),ex("Romanian Deadlift",3,8,12,5),ex("Lat Pulldown",3,8,12),ex("Lateral Raises",3,12,20,1),ex("Dumbbell Shrugs",3,10,15,2),ex("Cable Triceps Pushdown",2,10,15),ex("Supinated Biceps Curls",2,10,15,1)]}
};

export const LEGACY_PROGRAM: Record<DayKey, { label: string; title: string; exercises: ExerciseDef[] }> = {
  mon: {
    label: "Mon",
    title: "Monday",
    exercises: [
      ex("Chest Press", 3, 8, 12),
      ex("Incline Chest Press", 3, 8, 12),
      ex("Low Row", 3, 8, 12),
      ex("Leg Press", 3, 10, 12, 5),
      ex("Lateral Raises", 3, 12, 15, 1),
      ex("Dumbbell Shrugs", 2, 10, 15, 2),
      ex("Seated Dips", 3, 10, 15),
    ],
  },
  wed: {
    label: "Wed",
    title: "Wednesday",
    exercises: [
      ex("Hack Squat", 3, 8, 12, 5),
      ex("Lat Pulldown", 3, 8, 12),
      ex("T-Bar Row", 3, 8, 12),
      ex("Leg Curl", 3, 10, 15),
      ex("Reverse Pec Deck", 3, 12, 15),
      ex("Hammer Curls", 2, 10, 12, 1),
    ],
  },
  fri: {
    label: "Fri",
    title: "Friday",
    exercises: [
      ex("Incline Chest Press", 3, 8, 12),
      ex("Pec Deck", 3, 10, 15),
      ex("Shoulder Press", 2, 8, 12),
      ex("Lat Pulldown", 3, 8, 12),
      ex("Lateral Raises", 3, 12, 15, 1),
      ex("Dumbbell Shrugs", 2, 10, 15, 2),
    ],
  },
};

export const CORE: ExerciseDef[] = [
  { id: "dead-bugs", name: "Dead Bugs (per side)", sets: 2, min: 8, max: 12, step: 0 },
  { id: "reverse-crunch", name: "Reverse Crunch", sets: 2, min: 10, max: 15, step: 0 },
];

export interface SetEntry {
  w: string;
  r: string;
  done: boolean;
  manualWeight?: boolean;
  rir?: number;
}
export interface ExerciseLog {
  id: string;
  name: string;
  min: number;
  max: number;
  sets: SetEntry[];
  definition?: ExerciseDef;
  plannedSets?: number;
  position?: number;
  skipped?: boolean;
}
export interface Session {
  id: string;
  day: DayKey;
  date: string; // ISO
  durationSec: number;
  workoutName?: string;
  exercises: ExerciseLog[];
}
export interface ActiveWorkout {
  day: DayKey;
  startedAt: number;
  elapsedSec?: number;
  restEnd?: number;
  workoutName?: string;
  paused?: boolean;
  lastActivity?: number;
  core: boolean;
  exercises: ExerciseLog[];
  coreLogs: ExerciseLog[];
}
export interface BodyEntry {
  date: string; // yyyy-mm-dd
  weight?: number;
  waist?: number;
}
export interface AppData {
  version: 1;
  profile: { weightKg: number; heightCm: number };
  sessions: Session[];
  body: BodyEntry[];
  active: ActiveWorkout | null;
  restDefault: number;
  hiddenWorkouts?: string[];
  customExercises?: ExerciseDef[];
  preferredAlternatives?: Record<string, string>;
  extraWorkouts?: Record<string, ExerciseDef[]>;
  programmeAccepted?: boolean;
  workoutNames?: Partial<Record<DayKey,string>>;
  customProgram?: Record<DayKey, ExerciseDef[]>;
}

export const STORAGE_KEY = "gym60:v1";

export const defaultData = (): AppData => ({
  version: 1,
  profile: { weightKg: 80, heightCm: 183 },
  sessions: [],
  body: [],
  active: null,
  restDefault: 90,
  programmeAccepted: true,
  customProgram: undefined,
});

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validLog(value: unknown): boolean {
  return object(value) && typeof value.id === "string" && typeof value.name === "string"
    && Number.isFinite(value.min) && Number.isFinite(value.max)
    && (value.definition === undefined || validDefinition(value.definition))
    && Array.isArray(value.sets) && value.sets.every(set => object(set)
      && typeof set.w === "string" && typeof set.r === "string" && typeof set.done === "boolean");
}

export function isAppData(x: unknown): x is AppData {
  if (!object(x) || x.version !== 1 || !object(x.profile)
    || !Number.isFinite(x.profile.weightKg) || !Number.isFinite(x.profile.heightCm)
    || !Array.isArray(x.sessions) || !Array.isArray(x.body)) return false;
  const validSessions = x.sessions.every(session => object(session)
    && typeof session.id === "string" && typeof session.day === "string"
    && typeof session.date === "string" && Number.isFinite(Date.parse(session.date))
    && Number.isFinite(session.durationSec) && Array.isArray(session.exercises)
    && session.exercises.every(validLog));
  const validBody = x.body.every(entry => object(entry) && typeof entry.date === "string"
    && (entry.weight === undefined || Number.isFinite(entry.weight))
    && (entry.waist === undefined || Number.isFinite(entry.waist)));
  const validActive = x.active == null || (object(x.active) && typeof x.active.day === "string"
    && Number.isFinite(x.active.startedAt)
    && (x.active.elapsedSec === undefined || Number.isFinite(x.active.elapsedSec))
    && (x.active.lastActivity === undefined || Number.isFinite(x.active.lastActivity))
    && (x.active.restEnd === undefined || Number.isFinite(x.active.restEnd))
    && Array.isArray(x.active.exercises)
    && Array.isArray(x.active.coreLogs) && x.active.exercises.every(validLog) && x.active.coreLogs.every(validLog));
  const validPlans = [x.customProgram, x.extraWorkouts].every(plans => plans === undefined
    || (object(plans) && Object.values(plans).every(list => Array.isArray(list) && list.every(validDefinition))));
  return validSessions && validBody && validActive && validPlans
    && (x.customExercises === undefined || (Array.isArray(x.customExercises) && x.customExercises.every(validDefinition)))
    && (x.hiddenWorkouts === undefined || (Array.isArray(x.hiddenWorkouts) && x.hiddenWorkouts.every(id => typeof id === "string")))
    && (x.preferredAlternatives === undefined || (object(x.preferredAlternatives)
      && Object.values(x.preferredAlternatives).every(id => typeof id === "string")))
    && (x.workoutNames === undefined || (object(x.workoutNames) && Object.values(x.workoutNames).every(name => typeof name === "string")));
}

function validDefinition(value: unknown): boolean {
  return object(value) && typeof value.id === "string" && typeof value.name === "string"
    && Number.isFinite(value.sets) && Number.isFinite(value.min)
    && Number.isFinite(value.max) && Number.isFinite(value.step);
}

export function migrate(data: AppData): AppData {
  return { ...defaultData(), ...data, programmeAccepted: data.programmeAccepted ?? false };
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultData();
    const parsed = JSON.parse(raw);
    return isAppData(parsed) ? migrate(parsed) : defaultData();
  } catch {
    return defaultData();
  }
}

export function saveData(d: AppData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
  } catch {
    /* storage full or blocked */
  }
}

export function lastLog(sessions: Session[], exId: string): ExerciseLog | undefined {
  const sorted = [...sessions].sort((a, b) => b.date.localeCompare(a.date));
  for (const s of sorted) {
    const l = s.exercises.find((e) => e.id === exId && e.sets.some((x) => x.done));
    if (l) return l;
  }
  return undefined;
}

export interface Suggestion {
  weight: number | null;
  text: string;
  targets?: number[];
  kind: "up" | "hold" | "reps" | "new";
}

/**
 * Double progression: reach the top of the rep range on every set, then add weight.
 * Any set below the minimum → hold the weight. Otherwise → add reps at same weight.
 */
export function validReps(value: string): boolean {
  const reps = Number(value);
  return Number.isInteger(reps) && reps > 0;
}

export function validWeight(value: string): boolean {
  return value.trim() !== "" && Number.isFinite(Number(value)) && Number(value) >= 0;
}

export function patchSets(sets: SetEntry[], index: number, patch: Partial<SetEntry>): SetEntry[] {
  return sets.map((set, i) => {
    if (i === index) return { ...set, ...patch, ...(i > 0 && patch.w !== undefined ? { manualWeight: true } : {}) };
    if (index === 0 && patch.w !== undefined && !set.done && !set.manualWeight) return { ...set, w: patch.w };
    return set;
  });
}

export function suggest(def: Pick<ExerciseDef, "min" | "max" | "step"> & { sets?: number }, last?: ExerciseLog): Suggestion {
  const done = last?.sets.filter(s => s.done && validWeight(s.w) && validReps(s.r)) ?? [];
  const weight = done[0] ? Number(done[0].w) : null;
  if (weight === null) return { weight: null, kind: "new", text: "Choose a weight you can lift with good form." };
  const comparable = done.length === last?.sets.length && done.length === (def.sets ?? last?.sets.length)
    && done.every(s => Number(s.w) === weight) && last.min === def.min && last.max === def.max;
  if (!comparable) return { weight, kind: "hold", text: "Use a familiar weight while you establish a comparable baseline." };
  const w = weight;
  const top = done;
  const reps = done.map(s => Number(s.r));
  if (def.step > 0 && reps.every((r) => r >= def.max) && top.length === (def.sets ?? last?.sets.length) && top.length === done.length && top.every(s => s.rir === undefined || s.rir >= 1)) {
    const nw = Number((w + def.step).toFixed(4));
    return { weight: nw, kind: "up", targets: reps.map(() => def.min), text: `Hit ${def.max} reps on all sets — try ${nw} kg.` };
  }
  if (reps.some((r) => r < def.min)) {
    return { weight: w, kind: "hold", targets: reps.map(reps => Math.max(reps, def.min)), text: `Below ${def.min} reps last time — stay at ${w} kg and build reps.` };
  }
  const targets = reps.map(r => Math.min(r, def.max));
  let i = targets.length - 1; while (i >= 0 && targets[i] >= def.max) i--;
  if (i < 0) return { weight: w, kind: "hold", targets, text: `Stay at ${w} kg and repeat those reps with good form.` };
  targets[i] += 1;
  return { weight: w, kind: "reps", targets, text: `Last time: ${reps.join(" / ")} at ${w} kg. Aim for one more good rep overall.` };
}

export function newWorkout(day: DayKey, sessions: Session[], core: boolean, program = PROGRAM[day]?.exercises ?? []): ActiveWorkout {
  const mk = (d: ExerciseDef): ExerciseLog => {
    const s = sessionSuggestion(d, sessions);
    const w = s.weight != null ? String(s.weight) : "";
    return {
      id: d.id,
      name: d.name,
      min: d.min,
      max: d.max,
      definition: d,
      plannedSets: d.sets,
      sets: Array.from({ length: d.sets }, () => ({ w, r: "", done: false })),
    };
  };
  return {
    day,
    startedAt: Date.now(),
    elapsedSec: 0,
    lastActivity: Date.now(),
    core,
    exercises: program.map((definition, position) => ({ ...mk(definition), position })),
    coreLogs: CORE.map(mk),
  };
}

export function todayKey(date = new Date()): DayKey {
  const d = date.getDay();
  if (d === 1 || d === 2) return "mon";
  if (d === 3 || d === 4) return "wed";
  return "fri";
}

export const fmt = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
const metadata: Record<string, [string, string[], string, string, number]> = {
  "chest-press": ["Chest", ["Triceps", "Shoulders"], "Machine", "Horizontal press", 120],
  "incline-chest-press": ["Chest", ["Shoulders", "Triceps"], "Machine", "Incline press", 120],
  "low-row": ["Back", ["Biceps"], "Machine", "Horizontal pull", 120],
  "t-bar-row": ["Back", ["Biceps", "Traps"], "Machine", "Horizontal pull", 120],
  "cable-row": ["Back", ["Biceps"], "Cable", "Horizontal pull", 120],
  "dumbbell-row": ["Back", ["Biceps"], "Dumbbell", "Horizontal pull", 120],
  "lat-pulldown": ["Back", ["Biceps"], "Cable", "Vertical pull", 120],
  "leg-press": ["Quads", ["Glutes"], "Machine", "Knee-dominant press", 150],
  "hack-squat": ["Quads", ["Glutes"], "Machine", "Knee-dominant press", 150],
  "leg-extension": ["Quads", [], "Machine", "Knee extension", 75],
  "leg-curl": ["Hamstrings", [], "Machine", "Knee flexion", 75],
  "romanian-deadlift": ["Hamstrings", ["Glutes", "Back"], "Barbell", "Hip hinge", 150],
  "calf-raises": ["Calves", [], "Machine", "Plantar flexion", 75],
  "lateral-raises": ["Shoulders", [], "Dumbbell", "Lateral raise", 75],
  "dumbbell-shrugs": ["Traps", [], "Dumbbell", "Scapular elevation", 75],
  "seated-dips": ["Triceps", ["Chest", "Shoulders"], "Machine", "Dip", 120],
  "cable-triceps-pushdown": ["Triceps", [], "Cable", "Elbow extension", 75],
  "hammer-curls": ["Biceps", ["Forearms"], "Dumbbell", "Neutral-grip curl", 75],
  "supinated-biceps-curls": ["Biceps", [], "Dumbbell", "Supinated curl", 75],
  "cable-rear-delt-fly": ["Shoulders", ["Back"], "Cable", "Rear delt fly", 75],
  "reverse-pec-deck": ["Shoulders", ["Back"], "Machine", "Rear delt fly", 75],
  "pec-deck": ["Chest", [], "Machine", "Chest fly", 75],
  "shoulder-press": ["Shoulders", ["Triceps"], "Machine", "Vertical press", 120],
  "cable-crunch": ["Core", [], "Cable", "Trunk flexion", 75],
  "reverse-crunch": ["Core", [], "Bodyweight", "Trunk flexion", 75],
  "dead-bugs": ["Core", [], "Bodyweight", "Anti-extension", 75],
  "neutral-grip-lat-pulldown": ["Back", ["Biceps"], "Cable", "Vertical pull", 120],
  "dumbbell-romanian-deadlift": ["Hamstrings", ["Glutes", "Back"], "Dumbbell", "Hip hinge", 150],
  "dumbbell-chest-press": ["Chest", ["Triceps", "Shoulders"], "Dumbbell", "Horizontal press", 120],
  "incline-dumbbell-press": ["Chest", ["Triceps", "Shoulders"], "Dumbbell", "Incline press", 120],
  "cable-lateral-raise": ["Shoulders", [], "Cable", "Lateral raise", 75],
};

function withMetadata(definition: ExerciseDef): ExerciseDef {
  const entry = metadata[definition.id];
  if (!entry) return definition;
  const [primary, secondary, equipment, movement, rest] = entry;
  return { primary, secondary, equipment, movement, rest, ...definition };
}

export const LIBRARY = [...new Map([
  ...Object.values(LEGACY_PROGRAM).flatMap(plan => plan.exercises),
  ...Object.values(PROGRAM).flatMap(plan => plan.exercises),
  ...CORE, ex("Dumbbell Row", 3, 8, 12), ex("Cable Row", 3, 8, 12), ex("Leg Extension", 3, 10, 15),
  ex("Neutral Grip Lat Pulldown", 3, 8, 12), ex("Dumbbell Romanian Deadlift", 3, 8, 12),
  ex("Dumbbell Chest Press", 3, 8, 12), ex("Incline Dumbbell Press", 3, 8, 12), ex("Cable Lateral Raise", 3, 12, 20, 1),
].map(definition => [definition.id, withMetadata(definition)])).values()];

export function exerciseLibrary(data: AppData): ExerciseDef[] {
  return [...new Map([...LIBRARY,
    ...Object.values(data.customProgram ?? {}).flat(),
    ...Object.values(data.extraWorkouts ?? {}).flat(),
    ...(data.customExercises ?? []),
  ].map(definition => [definition.id, withMetadata(definition)])).values()];
}

export function alternatives(id: string, library: ExerciseDef[]): ExerciseDef[] {
  const source = library.find(def => def.id === id);
  if (!source?.movement || !source.primary) return [];
  return library.filter(def => def.id !== id && def.primary === source.primary && def.movement === source.movement)
    .sort((a, b) => Number(b.equipment === source.equipment) - Number(a.equipment === source.equipment));
}

export function stagnation(sessions: Session[], id: string): boolean {
  const logs = [...sessions].sort((a, b) => b.date.localeCompare(a.date))
    .map(session => session.exercises.find(log => log.id === id)).filter(log => log !== undefined).slice(0, 3);
  if (logs.length !== 3) return false;
  const [first] = logs;
  if (!logs.every(log => log.sets.length > 0 && log.sets.length === first.sets.length
    && log.position === first.position && log.min === first.min && log.max === first.max
    && log.sets.length === (log.plannedSets ?? log.sets.length)
    && log.sets.every((set, index) => set.done && validWeight(set.w) && validReps(set.r)
      && Number(set.w) === Number(first.sets[index].w) && set.rir === first.sets[index].rir))) return false;
  const totals = logs.map(log => log.sets.reduce((sum, set) => sum + Number(set.r), 0));
  return totals.every(total => total === totals[0]);
}

export function restFor(log: ExerciseLog, fallback: number): number {
  return log.definition?.rest ?? metadata[log.id]?.[4] ?? fallback;
}

export function estimateMinutes(logs: ExerciseLog[], fallback: number): number {
  return Math.ceil(logs.filter(log => !log.skipped).reduce((total, log) => {
    const remaining = log.sets.filter(set => !set.done).length;
    return total + (remaining ? remaining * 45 + (remaining - 1) * restFor(log, fallback) + 90 : 0);
  }, 0) / 60);
}

export function workoutPlans(data: AppData): Record<string, {label: string; title: string; exercises: ExerciseDef[]}> {
  const base = data.programmeAccepted ? PROGRAM : LEGACY_PROGRAM;
  const plans = Object.entries(base).map(([id, plan]) => [id, {
    label: data.workoutNames?.[id] ?? plan.label,
    title: data.workoutNames?.[id] ?? plan.title,
    exercises: (data.customProgram?.[id] ?? plan.exercises).map(withMetadata),
  }] as const);
  for (const [id, exercises] of Object.entries(data.extraWorkouts ?? {})) {
    const name = data.workoutNames?.[id] ?? "Custom workout";
    plans.push([id, { label: name, title: name, exercises: exercises.map(withMetadata) }]);
  }
  return Object.fromEntries(plans.filter(([id]) => !data.hiddenWorkouts?.includes(id)));
}

export function savePlan(data: AppData, id: string, name: string, exercises: ExerciseDef[]): AppData {
  const oldName = workoutPlans(data)[id]?.title;
  const sessions = oldName && oldName !== name
    ? data.sessions.map(session => session.day === id && !session.workoutName ? { ...session, workoutName: oldName } : session)
    : data.sessions;
  const workoutNames = { ...data.workoutNames, [id]: name };
  const customExercises = [...new Map([...(data.customExercises ?? []), ...exercises.filter(definition =>
    !LIBRARY.some(builtIn => builtIn.id === definition.id))].map(definition => [definition.id, definition])).values()];
  if (Object.hasOwn(PROGRAM, id)) {
    return { ...data, sessions, workoutNames, customExercises, customProgram: { ...data.customProgram, [id]: exercises } };
  }
  return { ...data, sessions, workoutNames, customExercises, extraWorkouts: { ...data.extraWorkouts, [id]: exercises } };
}

export function deletePlan(data: AppData, id: string): AppData {
  const title = workoutPlans(data)[id]?.title;
  const sessions = data.sessions.map(session => session.day === id && !session.workoutName && title
    ? { ...session, workoutName: title } : session);
  if (Object.hasOwn(PROGRAM, id)) {
    return { ...data, sessions, hiddenWorkouts: [...(data.hiddenWorkouts ?? []), id] };
  }
  const extraWorkouts = { ...data.extraWorkouts };
  const workoutNames = { ...data.workoutNames };
  const customExercises = exerciseLibrary(data).filter(definition => !LIBRARY.some(item => item.id === definition.id));
  delete extraWorkouts[id];
  delete workoutNames[id];
  return { ...data, sessions, extraWorkouts, workoutNames, customExercises };
}

export function restoreDefaults(data: AppData, id?: string): AppData {
  const ids = id ? [id] : Object.keys(PROGRAM);
  const customProgram = { ...data.customProgram };
  const workoutNames = { ...data.workoutNames };
  for (const key of ids) {
    delete customProgram[key];
    delete workoutNames[key];
  }
  const sessions = data.sessions.map(session => session.workoutName || !ids.includes(session.day)
    ? session
    : { ...session, workoutName: data.workoutNames?.[session.day] ?? LEGACY_PROGRAM[session.day]?.title });
  return { ...data, sessions, customProgram, workoutNames, programmeAccepted: id ? data.programmeAccepted : true,
    hiddenWorkouts: data.hiddenWorkouts?.filter(key => !ids.includes(key)) };
}

export function switchWorkout(active: ActiveWorkout, next: ActiveWorkout): ActiveWorkout {
  const completed = active.exercises.filter(log => log.sets.some(set => set.done));
  const pending = next.exercises.filter(log => !completed.some(previous => previous.id === log.id));
  return { ...active, day: next.day, workoutName: next.workoutName, exercises: [...completed, ...pending] };
}

export function trainingBalance(data: AppData, now: number) {
  const rows: Record<string, { planned: number; direct: number; secondary: number }> = {};
  const row = (muscle: string) => rows[muscle] ??= { planned: 0, direct: 0, secondary: 0 };
  const sessions = data.sessions.filter(session => {
    const date = Date.parse(session.date);
    return date <= now && date > now - 7 * 86400000;
  });
  const library = exerciseLibrary(data);
  for (const plan of Object.values(workoutPlans(data))) {
    for (const exercise of plan.exercises) row(exercise.primary ?? "Other").planned += exercise.sets;
  }
  for (const session of sessions) {
    for (const log of session.exercises) {
      const definition = log.definition ?? library.find(def => def.id === log.id);
      const sets = log.sets.filter(set => set.done && validReps(set.r)).length;
      row(definition?.primary ?? "Other").direct += sets;
      for (const muscle of definition?.secondary ?? []) row(muscle).secondary += sets;
    }
  }
  return { rows, frequency: sessions.length };
}

export const SESSION_IDLE_MS = 30 * 60 * 1000;

export function tickSession(active: ActiveWorkout, previous: number, now: number): ActiveWorkout {
  const delta = now - previous;
  if (active.paused || now - (active.lastActivity ?? active.startedAt) >= SESSION_IDLE_MS || delta <= 0 || delta > 5000) return active;
  return { ...active, elapsedSec: (active.elapsedSec ?? 0) + delta / 1000 };
}

export function performanceMessage(log: ExerciseLog, previous?: ExerciseLog): string | undefined {
  if (!previous || previous.sets.length !== log.sets.length || previous.min !== log.min || previous.max !== log.max) return;
  const valid = (set: SetEntry) => set.done && validWeight(set.w) && validReps(set.r);
  if (!previous.sets.every(valid) || !log.sets.every(valid)) return;
  const pairs = log.sets.map((set, index) => [set, previous.sets[index]]);
  const reps = (sets: SetEntry[]) => sets.reduce((sum, set) => sum + Number(set.r), 0);
  if (pairs.every(([set, old]) => Number(set.w) === Number(old.w))) {
    if (reps(log.sets) > reps(previous.sets)) return "Same weight, more total reps.";
    const remaining = log.sets.reduce((sum, set) => sum + Math.max(0, log.max - Number(set.r)), 0);
    if (remaining > 0 && remaining <= 3) return `${remaining} more ${remaining === 1 ? "rep" : "reps"} across your sets to reach the top of the range.`;
  }
  if (pairs.every(([set, old]) => Number(set.w) > Number(old.w) && Number(set.r) >= log.min)) return "Higher weight across every set.";
  const volume = (sets: SetEntry[]) => sets.reduce((sum, set) => sum + Number(set.w) * Number(set.r), 0);
  if (log.sets.every(set => Number(set.r) >= log.min) && volume(log.sets) > volume(previous.sets)) return "More total kg × reps than last time.";
}

export function sessionSuggestion(definition: ExerciseDef, sessions: Session[]): Suggestion {
  const recent = [...sessions].sort((a, b) => b.date.localeCompare(a.date))
    .map(session => session.exercises.find(log => log.id === definition.id))
    .filter((log): log is ExerciseLog => log !== undefined && log.sets.some(set => set.done));
  const latest = recent[0];
  const result = suggest(definition, latest);
  if (result.kind !== "up") return result;
  const preceding = recent[1];
  if (!preceding || !latest || preceding.sets.length !== definition.sets || preceding.min !== definition.min
    || preceding.max !== definition.max || preceding.position !== latest.position) return result;
  const comparable = preceding.sets.every((set, index) => set.done && validWeight(set.w) && validReps(set.r)
    && Number(set.w) === Number(latest.sets[index].w));
  if (comparable && preceding.sets.some(set => Number(set.r) < definition.min)) {
    return { weight: Number(latest.sets[0].w), kind: "hold",
      targets: latest.sets.map(() => definition.max), text: "Match the top of the range once more before increasing weight." };
  }
  return result;
}

export function exerciseTotals(sessions: Session[], id: string) {
  const sets = sessions.flatMap(session => session.exercises.filter(log => log.id === id).flatMap(log => log.sets))
    .filter(set => set.done && validReps(set.r));
  const weighted = sets.filter(set => validWeight(set.w));
  const best = weighted.reduce<SetEntry | undefined>((top, set) => !top || Number(set.w) > Number(top.w)
    || (Number(set.w) === Number(top.w) && Number(set.r) > Number(top.r)) ? set : top, undefined);
  return {
    reps: sets.reduce((sum, set) => sum + Number(set.r), 0),
    volume: weighted.reduce((sum, set) => sum + Number(set.w) * Number(set.r), 0),
    best,
  };
}
