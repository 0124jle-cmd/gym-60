import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Dumbbell, LineChart, Database, Timer, Flame, Plus, Trash2, Download, Upload, ChevronDown, X } from "lucide-react";
import {
  PROGRAM, LEGACY_PROGRAM, CORE, STORAGE_KEY, SESSION_IDLE_MS, tickSession, performanceMessage, sessionSuggestion, exerciseTotals, type ExerciseDef, type AppData, type DayKey, type ExerciseLog, type ActiveWorkout, type BodyEntry,
  alternatives, deletePlan, estimateMinutes, exerciseLibrary, migrate, patchSets, restFor, restoreDefaults, savePlan, stagnation, switchWorkout, trainingBalance, validReps, validWeight, workoutPlans, defaultData, loadData, saveData, newWorkout, todayKey, fmt, suggest, lastLog, isAppData,
} from "./lib/gym";
import { cn } from "./lib/utils";

type Tab = "train" | "progress" | "data";

export default function App() {
  const [data, setData] = useState<AppData>(defaultData);
  const [ready, setReady] = useState(false);
  const [storageIssue, setStorageIssue] = useState(false);
  const [tab, setTab] = useState<Tab>("train");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw && !isAppData(JSON.parse(raw))) setStorageIssue(true);
      else setData(loadData());
    } catch {
      setStorageIssue(true);
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready && !storageIssue) saveData(data);
  }, [data, ready, storageIssue]);

  const update = useCallback((change: (current: AppData) => AppData) => setData(change), []);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="pt-safe sticky top-0 z-30 border-b border-border bg-background/90 px-5 pb-3 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-end justify-between">
          <h1 className="font-display text-3xl font-extrabold leading-none">
            GYM <span className="text-primary">60</span>
          </h1>
          <span className="text-xs text-muted-foreground">{data.profile.weightKg} kg · {data.profile.heightCm} cm</span>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4 pb-32 pt-4">
        {storageIssue && <p role="alert" className="mb-3 rounded-xl border border-warning p-3 text-sm">Saved data could not be read. Your original browser data is still in place. Changes in this session won’t be saved until you import a valid backup.</p>}
        {ready && <div hidden={tab !== "train"}><Train data={data} update={update} /></div>}
        {!ready || tab === "train" ? null : tab === "progress" ? (
          <Progress data={data} update={update} />
        ) : (
          <DataTab data={data} setData={setData} onImport={() => setStorageIssue(false)} />
        )}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur">
        <div className="mx-auto grid max-w-xl grid-cols-3">
          {([["train", "Train", Dumbbell], ["progress", "Progress", LineChart], ["data", "Data", Database]] as const).map(([k, l, I]) => (
            <button key={k} onClick={() => setTab(k)} className={cn("flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold", tab === k ? "text-primary" : "text-muted-foreground")}>
              <I className="h-6 w-6" />{l}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

/* ---------------- TRAIN ---------------- */

const control = "min-h-11 rounded-xl bg-secondary px-3 py-2 text-sm font-semibold";

function ExercisePicker({ library, label, onPick }: {
  library: ExerciseDef[]; label: string; onPick: (definition: ExerciseDef) => void;
}) {
  const [query, setQuery] = useState("");
  const matches = library.filter(definition => [definition.name, definition.primary, definition.equipment]
    .join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <details className="rounded-xl border border-border p-3">
    <summary className="cursor-pointer py-2 font-semibold">{label}</summary>
    <input aria-label="Search exercises" type="search" value={query} onChange={event => setQuery(event.target.value)}
      className="my-2 min-h-11 w-full rounded-xl bg-muted px-3" placeholder="Search name, muscle or equipment" />
    <ul className="max-h-48 overflow-auto">
      {matches.map(definition => <li key={definition.id}><button className="min-h-11 w-full text-left" onClick={() => onPick(definition)}>
        {definition.name} <small className="text-muted-foreground">{definition.equipment}</small>
      </button></li>)}
    </ul>
    {!matches.length && <p className="py-2 text-sm text-muted-foreground">No matching exercises.</p>}
  </details>;
}

function Train({ data, update }: { data: AppData; update: (f: (d: AppData) => AppData) => void }) {
  const [day, setDay] = useState<DayKey>(() => todayKey());
  const [core, setCore] = useState(false);
  const [editor, setEditor] = useState<{ id: string; title: string; exercises: ExerciseDef[] }>();
  const [confirmation, setConfirmation] = useState<{ label: string; action: () => void }>();
  const plans = workoutPlans(data);
  const selected = plans[day] ? day : Object.keys(plans)[0];
  const plan = selected ? plans[selected] : undefined;

  if (data.active) return <ActiveView data={data} active={data.active} update={update} />;
  if (editor) return <WorkoutEditor key={editor.id} name={editor.title} exercises={editor.exercises} library={exerciseLibrary(data)}
    onSave={(name, exercises) => {
      update(current => savePlan(current, editor.id, name, exercises));
      setDay(editor.id);
      setEditor(undefined);
    }} onCancel={() => setEditor(undefined)} />;

  return <div className="space-y-4">
    <div aria-label="Workout plans" className="flex flex-wrap gap-2">
      {Object.entries(plans).map(([id, item]) => <button key={id} aria-pressed={selected === id}
        className={cn(control, selected === id && "bg-primary text-primary-foreground")} onClick={() => setDay(id)}>{item.label}</button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <button className={control} onClick={() => setEditor({ id: crypto.randomUUID(), title: "", exercises: [] })}>New workout</button>
      {!data.programmeAccepted && <button className={control} onClick={() => update(current => ({ ...current, programmeAccepted: true }))}>Use revised programme</button>}
      {data.hiddenWorkouts?.filter(id => Object.hasOwn(PROGRAM, id)).map(id =>
        <button key={id} className={control} onClick={() => setConfirmation({ label: "Restore this default workout?", action: () => update(current => restoreDefaults(current, id)) })}>Restore {PROGRAM[id].label}</button>
      )}
      <button className={control} onClick={() => setConfirmation({ label: "Restore the revised A/B/C defaults? This replaces edits to A, B and C.", action: () => update(current => restoreDefaults(current)) })}>Restore default programme</button>
    </div>
    {confirmation && <section role="alert" className="space-y-2 rounded-xl border border-border p-3">
      <p>{confirmation.label}</p>
      <div className="flex gap-2"><button className={control} onClick={() => { confirmation.action(); setConfirmation(undefined); }}>Confirm</button>
      <button className={control} onClick={() => setConfirmation(undefined)}>Cancel</button></div>
    </section>}
    {plan && <>
      <WarmUp />
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="font-display text-2xl font-bold uppercase">{plan.title}</h2>
        <div className="my-2 flex flex-wrap gap-2">
          <button className={control} onClick={() => setEditor({ id: selected, ...plan })}>Edit workout</button>
          <button className={control} onClick={() => setEditor({ id: crypto.randomUUID(), title: plan.title + " copy", exercises: plan.exercises })}>Duplicate</button>
          <button className={control} onClick={() => setConfirmation({ label: "Delete this workout plan? Logged sessions are kept.", action: () => update(current => deletePlan(current, selected)) })}>Delete plan</button>
          {Object.hasOwn(PROGRAM, selected) && <button className={control} onClick={() => setConfirmation({ label: "Restore the default exercises and name for this workout?", action: () => update(current => restoreDefaults(current, selected)) })}>Restore default</button>}
        </div>
        <ul className="divide-y divide-border">
          {plan.exercises.map((exercise, index) => <li key={exercise.id + index} className="flex justify-between gap-3 py-3">
            <span>{exercise.name}</span><span className="shrink-0 text-muted-foreground">{exercise.sets} × {exercise.min}–{exercise.max}</span>
          </li>)}
        </ul>
      </section>
      <label className="flex min-h-14 items-center justify-between rounded-2xl border border-border bg-card px-4">
        Add core finisher <input type="checkbox" checked={core} onChange={event => setCore(event.target.checked)} className="h-6 w-6 accent-primary" />
      </label>
      <button className="min-h-16 w-full rounded-2xl bg-primary font-display text-xl font-bold text-primary-foreground"
        onClick={() => update(current => ({ ...current, active: { ...newWorkout(selected, current.sessions, core, plan.exercises), workoutName: plan.title } }))}>Start {plan.title}</button>
    </>}
  </div>;
}

function WorkoutEditor({ name, exercises, library, onSave, onCancel }: {
  name: string; exercises: ExerciseDef[]; library: ExerciseDef[];
  onSave: (name: string, exercises: ExerciseDef[]) => void; onCancel: () => void;
}) {
  const [title, setTitle] = useState(name);
  const [draft, setDraft] = useState<ExerciseDef[]>(() => exercises.map(exercise => ({ ...exercise })));
  const patch = (i: number, p: Partial<ExerciseDef>) => setDraft(v => v.map((e,j) => i === j ? {...e,...p} : e));
  const move = (i: number, delta: number) => setDraft(v => {
    const j = i + delta;
    if (j < 0 || j >= v.length) return v;
    const next = [...v]; [next[i],next[j]] = [next[j],next[i]]; return next;
  });
  const valid = title.trim() && draft.length > 0 && draft.every(e => e.name.trim() && Number.isInteger(e.sets) && e.sets >= 1 && e.sets <= 12 && Number.isInteger(e.min) && e.min >= 1 && Number.isInteger(e.max) && e.max >= e.min && e.max <= 100 && Number.isFinite(e.step) && e.step >= 0 && (e.rest === undefined || (Number.isFinite(e.rest) && e.rest >= 0 && e.rest <= 600)));
  return <section className="space-y-3 rounded-2xl border border-primary bg-card p-4">
    <h2 className="font-display text-xl font-bold uppercase">Edit exercises</h2>
    <label className="block text-sm">Workout name
      <input className="mt-1 min-h-12 w-full rounded-xl bg-muted p-3" value={title} onChange={event => setTitle(event.target.value)} />
    </label>
    {draft.map((e,i) => <div key={e.id} className="space-y-2 rounded-xl border border-border p-3">
      <div className="flex gap-2">
        <input aria-label="Exercise name" readOnly={library.some(item => item.id === e.id)} className="min-h-11 min-w-0 flex-1 rounded-lg bg-muted p-2" value={e.name} onChange={ev => patch(i,{name:ev.target.value})} />
        <button aria-label="Move up" disabled={i===0} onClick={() => move(i,-1)} className="min-h-11 min-w-11 rounded-lg disabled:opacity-30">↑</button>
        <button aria-label="Move down" disabled={i===draft.length-1} onClick={() => move(i,1)} className="min-h-11 min-w-11 rounded-lg disabled:opacity-30">↓</button>
        <button aria-label="Remove exercise" onClick={() => setDraft(v => v.filter((_,j)=>j!==i))} className="min-h-11 min-w-11 text-destructive"><Trash2 className="h-5 w-5"/></button>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {([["Sets","sets"],["Min reps","min"],["Max reps","max"],["Step kg","step"],["Rest sec","rest"]] as const).map(([label,key]) => <label key={key} className="text-xs text-muted-foreground">{label}<input type="number" min={key==="step"||key==="rest"?0:1} step={key==="step"?"any":"1"} className="mt-1 w-full rounded-lg bg-muted p-2 text-foreground" value={e[key] ?? ""} onChange={ev => patch(i,{[key]:key==="rest"&&ev.target.value===""?undefined:Number(ev.target.value)})}/></label>)}
      </div>
    </div>)}
    <ExercisePicker label="Add from exercise library" library={library.filter(item => !draft.some(exercise => exercise.id === item.id))}
      onPick={definition => setDraft(current => [...current, definition])} />
    <button className={control} onClick={() => setDraft(current => [...current, {
      id: "custom-" + crypto.randomUUID(), name: "New exercise", sets: 3, min: 8, max: 12, step: 2.5, rest: 90,
    }])}>Create custom exercise</button>
    <div className="flex gap-2">
      <button className="flex-1 rounded-xl bg-secondary p-3 font-semibold" onClick={onCancel}>Cancel</button>
      <button disabled={!valid} className="flex-1 rounded-xl bg-primary p-3 font-semibold text-primary-foreground disabled:opacity-40" onClick={() => onSave(title.trim(), draft.map(e => ({...e,name:e.name.trim()})))}>Save workout</button>
    </div>
  </section>;
}

function WarmUp() {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-2xl border border-border bg-card">
      <button onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center justify-between px-4">
        <span className="flex items-center gap-2 font-semibold"><Flame className="h-5 w-5 text-warning" />Warm-up (~5 min)</span>
        <ChevronDown className={cn("h-5 w-5 transition", open && "rotate-180")} />
      </button>
      {open && (
        <ol className="space-y-2 px-4 pb-4 text-sm text-muted-foreground">
          <li><b className="text-foreground">1.</b> 2–3 minutes easy movement (bike, rower, brisk walk).</li>
          <li><b className="text-foreground">2.</b> Dynamic mobility: arm circles, leg swings, hip openers, band pull-aparts.</li>
          <li><b className="text-foreground">3.</b> First big lift: 1–2 ramp-up sets (e.g. ~50% × 8, ~75% × 4) before working sets.</li>
          <li><b className="text-foreground">4.</b> Later heavy exercises: one lighter preparation set first.</li>
        </ol>
      )}
    </section>
  );
}

function useNow(active = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function beep() {
  try {
    navigator.vibrate?.([200, 100, 200]);
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    o.frequency.value = 880;
    o.connect(ctx.destination);
    o.start();
    o.onended = () => { void ctx.close(); };
    o.stop(ctx.currentTime + 0.35);
  } catch { /* ignore */ }
}

function ActiveView({ data, active, update }: { data: AppData; active: ActiveWorkout; update: (f: (d: AppData) => AppData) => void }) {
  const now = useNow();
  const [swapIndex, setSwapIndex] = useState<number>();
  const [permanent, setPermanent] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [restFinished, setRestFinished] = useState(false);
  const [lastRest, setLastRest] = useState<number>();
  const elapsed = active.elapsedSec ?? 0;
  const abandoned = now - (active.lastActivity ?? active.startedAt) >= SESSION_IDLE_MS;
  const paused = active.paused || abandoned;
  const restEnd = active.restEnd;
  const restLeft = restEnd ? Math.ceil((restEnd - now) / 1000) : 0;
  const mutate = (change: (session: ActiveWorkout) => ActiveWorkout) =>
    update(current => current.active ? { ...current, active: change(current.active) } : current);

  useEffect(() => {
    let tick = Date.now();
    const resetTick = () => { tick = Date.now(); };
    const timer = window.setInterval(() => {
      const previous = tick;
      tick = Date.now();
      if (document.hidden) return;
      const timestamp = tick;
      update(current => {
        if (!current.active) return current;
        const next = tickSession(current.active, previous, timestamp);
        return next === current.active ? current : { ...current, active: next };
      });
    }, 1000);
    document.addEventListener("visibilitychange", resetTick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", resetTick);
    };
  }, [update]);

  useEffect(() => {
    if (!restEnd || restLeft > 0) return;
    setRestFinished(true);
    if (!document.hidden) beep();
    update(current => current.active?.restEnd === restEnd
      ? { ...current, active: { ...current.active, restEnd: undefined } } : current);
  }, [restEnd, restLeft, update]);

  const startRest = (seconds: number) => {
    const timestamp = Date.now();
    setRestFinished(false);
    setLastRest(seconds);
    mutate(session => ({ ...session, restEnd: seconds ? timestamp + seconds * 1000 : undefined, lastActivity: timestamp }));
  };

  const editLog = (key: "exercises" | "coreLogs", index: number, change: (log: ExerciseLog) => ExerciseLog) => {
    const timestamp = Date.now();
    mutate(session => ({
      ...session, lastActivity: timestamp,
      [key]: session[key].map((log, position) => position === index ? change(log) : log),
    }));
  };

  const toggle = (key: "exercises" | "coreLogs", index: number, setIndex: number, done: boolean) => {
    const log = active[key][index];
    const set = log.sets[setIndex];
    const bodyweight = key === "coreLogs" || log.definition?.equipment === "Bodyweight";
    if (done && (!validReps(set.r) || (!validWeight(set.w) && !(bodyweight && set.w === "")))) return;
    editLog(key, index, current => ({ ...current, sets: patchSets(current.sets, setIndex, {
      done, ...(done && bodyweight && set.w === "" ? { w: "0" } : {}),
    }) }));
    if (done) startRest(restFor(log, data.restDefault));
  };

  const library = exerciseLibrary(data);
  const swap = (index: number, definition: ExerciseDef) => {
    update(current => {
      if (!current.active) return current;
      const session = current.active;
      const log = session.exercises[index];
      const replacement = newWorkout(session.day, current.sessions, false, [definition]).exercises[0];
      const exercises = [...session.exercises];
      const hasCompleted = log.sets.some(set => set.done);
      if (hasCompleted) exercises[index] = { ...log, skipped: true };
      exercises.splice(hasCompleted ? index + 1 : index, hasCompleted ? 0 : 1, replacement);
      const plan = workoutPlans(current)[session.day];
      const updated = permanent && plan ? savePlan(current, session.day, plan.title, plan.exercises.map(item =>
        item.id === log.id ? definition : item)) : current;
      return {
        ...updated, active: { ...session, exercises },
        preferredAlternatives: permanent ? { ...updated.preferredAlternatives, [log.id]: definition.id } : updated.preferredAlternatives,
      };
    });
    setSwapIndex(undefined);
    setPermanent(false);
  };

  const all = [...active.exercises, ...(active.core ? active.coreLogs : [])].flatMap((e) => e.sets);
  const doneCount = all.filter((s) => s.done).length;

  const finish = () => {
    update((d) => {
      if (!d.active) return d;
      if (!doneCount) return { ...d, active: null };
      const exs = [...d.active.exercises, ...(d.active.core ? d.active.coreLogs : [])];
      return {
        ...d,
        active: null,
        sessions: [...d.sessions, { id: crypto.randomUUID(), day: d.active.day, workoutName: d.active.workoutName, date: new Date(d.active.startedAt).toISOString(), durationSec: Math.round(d.active.elapsedSec ?? 0), exercises: exs.map((log, position) => ({ ...log, position })) }],
      };
    });
  };

  const pct = Math.min(100, (elapsed / 3600) * 100);
  const over = elapsed > 3600;

  return (
    <div className="space-y-4">
      <section className="sticky top-[calc(max(env(safe-area-inset-top),0.75rem)+3.25rem)] z-20 rounded-2xl border border-border bg-card/95 p-4 backdrop-blur">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">{active.workoutName ?? data.workoutNames?.[active.day] ?? LEGACY_PROGRAM[active.day]?.title ?? "Workout"} · {doneCount}/{all.length} sets</p>
            <p className={cn("font-display text-4xl font-extrabold tabular-nums", over ? "text-destructive" : "text-foreground")}>{fmt(elapsed)}<span className="text-lg text-muted-foreground"> / 60:00</span></p>
          </div>
          <button className={control} onClick={() => mutate(session => ({ ...session, paused: !paused, lastActivity: Date.now() }))}>{paused ? "Resume" : "Pause"}</button>
          <button className={control} onClick={() => setFinishing(true)}>Finish</button>
        </div>
        {abandoned && <p role="status" className="mt-1 text-sm">Session recovered after inactivity. Resume, finish, or <button className="underline" onClick={() => setDiscarding(true)}>discard</button>.</p>}
        {(finishing || discarding) && <div className="my-2 rounded-xl border border-border p-2">
          <p>{discarding ? "Discard this session and its logged sets?" : doneCount ? "Save the sets completed so far?" : "No completed sets. Discard this session?"}</p>
          <button className={control} onClick={() => discarding ? update(current => ({ ...current, active: null })) : finish()}>{discarding || !doneCount ? "Discard session" : "Save session"}</button>
          <button className={control} onClick={() => { setFinishing(false); setDiscarding(false); }}>Cancel</button>
        </div>}
        <p className="mt-1 text-xs text-muted-foreground">About {estimateMinutes([...active.exercises, ...(active.core ? active.coreLogs : [])], data.restDefault) + Math.ceil(Math.max(0, restLeft) / 60)} min remaining with planned rest</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div>
        <div className="mt-3 flex items-center gap-2">
          {restEnd ? (
            <>
              <div className="flex flex-1 items-center gap-2 rounded-xl bg-primary px-3 py-2 text-primary-foreground">
                <Timer className="h-5 w-5" /><span className="font-display text-2xl font-extrabold tabular-nums">{fmt(restLeft)}</span><span className="text-sm font-semibold">rest</span>
              </div>
              <button onClick={() => mutate(session => ({ ...session, restEnd: (session.restEnd ?? Date.now()) + 15000 }))} className="min-h-12 rounded-xl bg-secondary px-3 font-semibold">+15</button>
              <button aria-label="Stop rest" onClick={() => mutate(session => ({ ...session, restEnd: undefined }))} className="min-h-12 rounded-xl bg-secondary px-3"><X className="h-5 w-5" /></button>
            </>
          ) : (
            <>
              <button className={control} disabled={abandoned} onClick={() => startRest(lastRest ?? data.restDefault)}>Start {lastRest ?? data.restDefault}s rest</button>
              {restFinished && <span role="status" className="text-sm text-primary">Rest complete</span>}
            </>
          )}
        </div>
      </section>

      <fieldset disabled={abandoned} className="min-w-0 space-y-4 disabled:opacity-60">
      {active.exercises.map((log, index) => {
        const available = library.filter(item => !active.exercises.some(exercise => exercise.id === item.id));
        const suggested = alternatives(log.id, available.concat(library.filter(item => item.id === log.id)));
        const preferred = data.preferredAlternatives?.[log.id];
        const options = [...suggested, ...available.filter(item => !suggested.some(match => match.id === item.id))];
        if (preferred) options.sort((left, right) => Number(right.id === preferred) - Number(left.id === preferred));
        const change = (patch: (current: ExerciseLog) => ExerciseLog) => editLog("exercises", index, patch);
        return <div key={log.id + index} className="space-y-2">
          <ExerciseCard log={log} hint={sessionSuggestion(log.definition ?? { id: log.id, name: log.name, min: log.min, max: log.max, step: 2.5, sets: log.sets.length }, data.sessions)}
            previous={lastLog(data.sessions, log.id)} personalBest={exerciseTotals(data.sessions, log.id).best}
            onSet={(setIndex, patch) => change(current => ({ ...current, sets: patchSets(current.sets, setIndex, patch) }))}
            onToggle={(setIndex, done) => toggle("exercises", index, setIndex, done)} />
          {stagnation(data.sessions, log.id) && <p className="text-sm text-warning">Reps held steady across three comparable sessions. Maintain weight and review rest, recovery and technique.</p>}
          <details className="rounded-xl border border-border p-2">
            <summary className="cursor-pointer py-2 text-sm">{log.name} options</summary>
            <div className="flex flex-wrap gap-2">
              <button className={control} disabled={index === 0} onClick={() => mutate(session => {
                const exercises = [...session.exercises];
                [exercises[index - 1], exercises[index]] = [exercises[index], exercises[index - 1]];
                return { ...session, exercises };
              })}>Move up</button>
              <button className={control} onClick={() => change(current => ({ ...current, skipped: !current.skipped }))}>{log.skipped ? "Return to exercise" : "Skip exercise"}</button>
              <button className={control} onClick={() => { setSwapIndex(swapIndex === index ? undefined : index); setPermanent(false); }}>Substitute</button>
              <button className={control} disabled={log.sets.some(set => set.done)} onClick={() => mutate(session => ({
                ...session, exercises: session.exercises.filter((item, position) => position !== index || item.sets.some(set => set.done)),
              }))}>Remove exercise</button>
              {!log.skipped && <button className={control} onClick={() => change(current => ({ ...current,
                sets: [...current.sets, { w: current.sets[0]?.w ?? "", r: "", done: false }],
              }))}>Add set</button>}
              {!log.skipped && log.sets.length > 1 && log.sets.some(set => !set.done) && <button className={control} onClick={() => change(current => ({
                ...current, sets: current.sets.filter((_, position) => position !== current.sets.length - 1 - [...current.sets].reverse().findIndex(set => !set.done)),
              }))}>Remove last uncompleted set</button>}
            </div>
            {swapIndex === index && <div className="mt-2 space-y-2">
              <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={permanent} onChange={event => setPermanent(event.target.checked)} /> Update the workout plan too</label>
              {suggested.length > 0 && <p className="text-sm text-muted-foreground">Comparable alternatives appear first.</p>}
              <ExercisePicker label="Choose replacement" library={options} onPick={definition => swap(index, definition)} />
            </div>}
          </details>
        </div>;
      })}
      {active.core && (
        <>
          <h3 className="px-1 pt-2 font-display text-xl font-bold uppercase text-muted-foreground">Core finisher</h3>
          {active.coreLogs.map((e, i) => (
            <ExerciseCard key={e.id} log={e} bodyweight hint={{ weight: null, kind: "new", text: i === 0 ? "Slow and controlled, lower back stays in contact with the floor." : "Curl hips up off the floor; avoid swinging the legs." }} onSet={(si, p) => editLog("coreLogs", i, log => ({ ...log, sets: patchSets(log.sets, si, p) }))} onToggle={(si, d) => toggle("coreLogs", i, si, d)} />
          ))}
        </>
      )}
      <label className="block text-sm">Switch remaining workout
        <select className="mt-1 min-h-12 w-full rounded-xl bg-muted p-3" value="" onChange={event => {
          const id = event.target.value;
          const plan = workoutPlans(data)[id];
          if (!plan) return;
          mutate(session => switchWorkout(session, { ...newWorkout(id, data.sessions, false, plan.exercises), workoutName: plan.title }));
        }}>
          <option value="">Choose workout</option>
          {Object.entries(workoutPlans(data)).filter(([id]) => id !== active.day).map(([id, plan]) => <option key={id} value={id}>{plan.title}</option>)}
        </select>
        <span className="text-muted-foreground">Completed sets stay in this session.</span>
      </label>
      <ExercisePicker label="Add exercise to this session" library={library.filter(item => !active.exercises.some(log => log.id === item.id))}
        onPick={definition => mutate(session => ({ ...session, exercises: [
          ...session.exercises, newWorkout(session.day, data.sessions, false, [definition]).exercises[0],
        ] }))} />
      {!active.core && (
        <button onClick={() => update((d) => d.active ? ({ ...d, active: { ...d.active, core: true } }) : d)} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border text-muted-foreground">
          <Plus className="h-5 w-5" />Add core finisher
        </button>
      )}
      </fieldset>
    </div>
  );
}

function ExerciseCard({ log, hint, bodyweight = log.definition?.equipment === "Bodyweight", previous, personalBest, onSet, onToggle }: {
  log: ExerciseLog; hint: ReturnType<typeof suggest>; bodyweight?: boolean; previous?: ExerciseLog; personalBest?: ExerciseLog["sets"][number];
  onSet: (si: number, p: Partial<ExerciseLog["sets"][number]>) => void; onToggle: (si: number, d: boolean) => void;
}) {
  const newBest = personalBest && Number(personalBest.w) > 0 && !bodyweight && log.sets.some(set =>
    set.done && validWeight(set.w) && validReps(set.r) && Number(set.r) >= log.min
    && (Number(set.w) > Number(personalBest.w)
      || (Number(set.w) === Number(personalBest.w) && Number(set.r) > Number(personalBest.r))));
  const milestone = newBest ? "New personal best for this exercise." : performanceMessage(log, previous);
  const comparison = previous?.sets.length && previous.sets.length === log.sets.length && previous.sets.every(set => set.done && validReps(set.r) && validWeight(set.w))
    && previous.sets.every(set => Number(set.w) === Number(previous.sets[0].w))
    ? `Previous: ${previous.sets.map(set => set.r).join(" / ")} at ${previous.sets[0].w} kg` : undefined;
  const complete = log.sets.every((s) => s.done);
  return (
    <section className={cn("rounded-2xl border bg-card p-4", complete ? "border-primary/60" : "border-border")}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display text-2xl font-bold uppercase leading-tight">{log.name}</h3>
        <span className="shrink-0 text-sm text-muted-foreground">{log.sets.length}×{log.min}-{log.max}</span>
      </div>
      {log.skipped && <p className="text-sm text-muted-foreground">Skipped · {log.sets.filter(set => set.done).length} sets logged</p>}
      {!log.skipped && <>
      <p className={cn("mt-1 text-sm", hint.kind === "up" ? "text-primary" : hint.kind === "hold" ? "text-warning" : "text-muted-foreground")}>{hint.text}</p>
      {hint.targets && <p className="mt-2 text-sm text-primary">Suggested reps: {hint.targets.join(" / ")}</p>}
      {comparison && hint.kind !== "reps" && <p className="mt-1 text-xs text-muted-foreground">{comparison}</p>}
      {milestone && <p role="status" className="mt-1 text-sm text-primary">{milestone}</p>}
      <div className="mt-3 space-y-2">
        <div className="grid grid-cols-[2rem_1fr_1fr_3.5rem] gap-2 px-1 text-xs uppercase tracking-wider text-muted-foreground">
          <span>Set</span><span>{bodyweight ? "Extra kg" : "kg"}</span><span>Reps</span><span />
        </div>
        {log.sets.map((s, si) => (
          <div key={si} className="grid grid-cols-[2rem_1fr_1fr_3.5rem] items-center gap-2">
            <span className="text-center font-display text-xl font-bold text-muted-foreground">{si + 1}</span>
            <input aria-label={`Set ${si + 1} weight`} readOnly={s.done} inputMode="decimal" type="number" step="any" min="0" value={s.w} placeholder={bodyweight ? "BW" : "kg"} onChange={(e) => onSet(si, { w: e.target.value })} className={cn("h-14 w-full rounded-xl border border-input bg-background px-3 text-center text-lg font-semibold", s.done && "opacity-70")} />
            <input aria-label={`Set ${si + 1} reps`} readOnly={s.done} inputMode="numeric" type="number" min="1" value={s.r} placeholder={hint.targets?.[si] != null ? String(hint.targets[si]) : `${log.min}-${log.max}`} onChange={(e) => onSet(si, { r: e.target.value })} className={cn("h-14 w-full rounded-xl border border-input bg-background px-3 text-center text-lg font-semibold", s.done && "opacity-70")} />
            <button aria-label={`Mark set ${si + 1} done`} aria-pressed={s.done} disabled={!s.done && (!validReps(s.r) || (!validWeight(s.w) && !(bodyweight && s.w === "")))} onClick={() => onToggle(si, !s.done)} className={cn("flex h-14 w-14 items-center justify-center rounded-xl border-2 transition disabled:opacity-40", s.done ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground")}>
              <Check className="h-7 w-7" strokeWidth={3} />
            </button>
          </div>
        ))}
        {log.sets.map((s,si)=>s.done && <label key={"rir"+si} className="flex items-center justify-between text-xs text-muted-foreground">Set {si+1} · reps left (optional)<select value={s.rir ?? ""} onChange={e=>onSet(si,{rir:e.target.value===""?undefined:Number(e.target.value)})} className="min-h-11 rounded-lg bg-muted p-2"><option value="">Not logged</option>{[0,1,2,3].map(n=><option key={n} value={n}>{n===3?"3+":n}</option>)}</select></label>)}
      </div></>}
    </section>
  );
}

/* ---------------- PROGRESS ---------------- */

function Chart({ points, unit }: { points: { x: string; y: number }[]; unit: string }) {
  if (points.length < 2) return <p className="py-8 text-center text-sm text-muted-foreground">Log at least two entries to see a graph.</p>;
  const W = 320, H = 140, P = 8;
  const ys = points.map((p) => p.y);
  const min = Math.min(...ys), max = Math.max(...ys), span = max - min || 1;
  const pt = (i: number, y: number) => [P + (i / (points.length - 1)) * (W - 2 * P), H - P - ((y - min) / span) * (H - 2 * P)];
  const d = points.map((p, i) => (i ? "L" : "M") + pt(i, p.y).join(",")).join(" ");
  const last = points[points.length - 1]!;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>{max}{unit}</span><span className="font-semibold text-primary">Latest {last.y}{unit}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full">
        <path d={`${d} L${pt(points.length - 1, min)[0]},${H} L${P},${H} Z`} className="fill-primary/10" />
        <path d={d} className="fill-none stroke-primary" strokeWidth={2.5} strokeLinejoin="round" />
        {points.map((p, i) => { const [x, y] = pt(i, p.y); return <circle key={i} cx={x} cy={y} r={3.5} className="fill-primary" />; })}
      </svg>
      <div className="flex justify-between text-xs text-muted-foreground"><span>{points[0]!.x}</span><span>{min}{unit}</span><span>{last.x}</span></div>
    </div>
  );
}

const entry = (date: string, weight?: number, waist?: number): BodyEntry => {
  const e: BodyEntry = { date };
  if (weight != null) e.weight = weight;
  if (waist != null) e.waist = waist;
  return e;
};

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

function Progress({ data, update }: { data: AppData; update: (f: (d: AppData) => AppData) => void }) {
  const [w, setW] = useState("");
  const [waist, setWaist] = useState("");
  const [removeId, setRemoveId] = useState<string>();
  const balance = trainingBalance(data, Date.now());
  const untrained = Object.entries(balance.rows).filter(([, row]) => row.planned > 0 && row.direct === 0).map(([muscle]) => muscle);
  const allEx = useMemo(() => {
    const m = new Map<string, string>();
    Object.values(PROGRAM).forEach((p) => p.exercises.forEach((e) => m.set(e.id, e.name)));
    Object.values({...data.customProgram,...data.extraWorkouts}).forEach((es) => es.forEach((e) => m.set(e.id, e.name)));
    data.sessions.forEach((session) => session.exercises.forEach((e) => { if (!m.has(e.id)) m.set(e.id, e.name); }));
    return [...m];
  }, [data.customProgram, data.extraWorkouts, data.sessions]);
  const [exId, setExId] = useState(allEx[0]![0]);

  const body = [...data.body].sort((a, b) => a.date.localeCompare(b.date));
  const sessions = [...data.sessions].sort((a, b) => a.date.localeCompare(b.date));
  const totals = exerciseTotals(sessions, exId);
  const exPoints = sessions.flatMap((s) => {
    const l = s.exercises.find((e) => e.id === exId);
    const done = l?.sets.filter((x) => x.done && validWeight(x.w) && validReps(x.r) && Number(x.w) > 0) ?? [];
    return done.length ? [{ x: shortDate(s.date), y: Math.max(...done.map((x) => Number(x.w))) }] : [];
  });

  const addBody = () => {
    const wn = parseFloat(w), wa = parseFloat(waist);
    if (!(wn > 0) && !(wa > 0)) return;
    const date = new Date().toISOString().slice(0, 10);
    update((d) => {
      const rest = d.body.filter((b) => b.date !== date);
      const prev = d.body.find((b) => b.date === date);
      return { ...d, body: [...rest, entry(date, wn > 0 ? wn : prev?.weight, wa > 0 ? wa : prev?.waist)], profile: wn > 0 ? { ...d.profile, weightKg: wn } : d.profile };
    });
    setW(""); setWaist("");
  };

  const card = "rounded-2xl border border-border bg-card p-4";
  const input = "h-14 w-full rounded-xl border border-input bg-background px-3 text-lg font-semibold";
  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className="font-display text-2xl font-bold uppercase">Log body stats</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <input className={input} inputMode="decimal" type="number" placeholder="Weight kg" value={w} onChange={(e) => setW(e.target.value)} />
          <input className={input} inputMode="decimal" type="number" placeholder="Waist cm" value={waist} onChange={(e) => setWaist(e.target.value)} />
        </div>
        <button onClick={addBody} className="mt-2 min-h-14 w-full rounded-xl bg-primary font-semibold text-primary-foreground">Save today</button>
      </section>
      <section className={card}>
        <h3 className="mb-2 font-semibold">Training balance · last 7 days</h3>
        <p className="mb-2 text-sm text-muted-foreground">{balance.frequency} workouts · planned assumes one session per current template</p>
        <div className="grid grid-cols-[1fr_repeat(3,auto)] gap-x-3 gap-y-2 text-sm">
          <span>Muscle</span><span>Planned</span><span>Direct</span><span>Secondary</span>
          {Object.entries(balance.rows).sort(([left], [right]) => left.localeCompare(right)).map(([muscle, row]) =>
            <div className="contents" key={muscle}><span>{muscle}</span><span>{row.planned}</span><span>{row.direct}</span><span>{row.secondary}</span></div>)}
        </div>
        {untrained.length > 0 && <p className="mt-3 text-sm text-muted-foreground">Planned without direct sets this week: {untrained.join(", ")}.</p>}
      </section>
      <section className={card}><h3 className="mb-2 font-semibold">Body weight</h3><Chart unit=" kg" points={body.filter((b) => b.weight).map((b) => ({ x: shortDate(b.date), y: b.weight! }))} /></section>
      <section className={card}><h3 className="mb-2 font-semibold">Waist</h3><Chart unit=" cm" points={body.filter((b) => b.waist).map((b) => ({ x: shortDate(b.date), y: b.waist! }))} /></section>
      <section className={card}>
        <select value={exId} onChange={(e) => setExId(e.target.value)} className="mb-3 h-12 w-full rounded-xl border border-input bg-background px-3 font-semibold">
          {allEx.map(([id, n]) => <option key={id} value={id}>{n} — top set</option>)}
        </select>
        {totals.reps > 0 && <p className="text-sm text-muted-foreground">
          {totals.best && Number(totals.best.w) > 0 && <>Best recorded set {totals.best.w} kg × {totals.best.r} · </>}
          {totals.reps} total reps{totals.volume > 0 && <> · {Number(totals.volume.toFixed(2)).toLocaleString()} kg × reps</>}
        </p>}
        <Chart unit=" kg" points={exPoints} />
      </section>
      <section className={card}>
        <h3 className="mb-2 font-semibold">History ({data.sessions.length})</h3>
        {!sessions.length && <p className="text-sm text-muted-foreground">No workouts saved yet.</p>}
        <ul className="divide-y divide-border">
          {sessions.slice().reverse().map((s) => (
            <li key={s.id} className="flex items-center justify-between py-3">
              <div>
                <p className="font-semibold">{s.workoutName ?? data.workoutNames?.[s.day] ?? LEGACY_PROGRAM[s.day]?.title ?? "Custom workout"} · {new Date(s.date).toLocaleDateString()}</p>
                <p className="text-sm text-muted-foreground">{fmt(s.durationSec)}{s.durationSec > 10800 ? " (unusually long)" : ""} · {s.exercises.flatMap((e) => e.sets).filter((x) => x.done).length} sets</p>
              </div>
              {removeId === s.id ? <div className="flex flex-wrap gap-1">
                <button className={control} onClick={() => { update(current => ({ ...current, sessions: current.sessions.filter(session => session.id !== s.id) })); setRemoveId(undefined); }}>Delete session</button>
                <button className={control} onClick={() => setRemoveId(undefined)}>Cancel</button>
              </div> : <button aria-label="Delete saved session" className="flex h-12 w-12 items-center justify-center" onClick={() => setRemoveId(s.id)}><Trash2 className="h-5 w-5" /></button>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ---------------- DATA ---------------- */

function DataTab({ data, setData, onImport }: { data: AppData; setData: React.Dispatch<React.SetStateAction<AppData>>; onImport: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const bmi = data.profile.weightKg / (data.profile.heightCm / 100) ** 2;

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `gym60-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMsg("Backup downloaded.");
  };
  const importJson = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text());
      if (!isAppData(parsed)) throw new Error();
      if (!confirm("Replace all current data with this backup?")) return;
      setData(migrate(parsed));
      onImport();
      setMsg(`Imported ${parsed.sessions.length} workouts.`);
    } catch {
      setMsg("That file is not a valid GYM 60 backup.");
    }
  };

  const card = "rounded-2xl border border-border bg-card p-4";
  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className="font-display text-2xl font-bold uppercase">Your data</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Everything is stored only in this browser on this device. There is no account and no cloud sync.
          Clearing Safari data, private browsing, uninstalling the home-screen app, or iOS storage cleanup can
          erase it. Export a backup regularly and keep it in Files or iCloud Drive yourself.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={exportJson} className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground"><Download className="h-5 w-5" />Export JSON</button>
          <button onClick={() => fileRef.current?.click()} className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-secondary font-semibold"><Upload className="h-5 w-5" />Import JSON</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ""; }} />
        {msg && <p className="mt-3 text-sm text-primary">{msg}</p>}
      </section>
      <section className={card}>
        <h3 className="font-semibold">Profile</h3>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(["weightKg", "heightCm"] as const).map((k) => (
            <label key={k} className="text-xs uppercase tracking-wider text-muted-foreground">{k === "weightKg" ? "Weight kg" : "Height cm"}
              <input type="number" inputMode="decimal" value={data.profile[k]} onChange={(e) => setData(current => ({ ...current, profile: { ...current.profile, [k]: Number(e.target.value) || 0 } }))} className="mt-1 h-14 w-full rounded-xl border border-input bg-background px-3 text-lg font-semibold text-foreground" />
            </label>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">BMI {Number.isFinite(bmi) ? bmi.toFixed(1) : "–"} (a rough guide only; it doesn't distinguish muscle from fat).</p>
      </section>
      <section className={card}>
        <label className="block font-semibold">Manual rest timer (seconds)
          <input type="number" min="15" max="600" inputMode="numeric" defaultValue={data.restDefault}
            onBlur={event => {
              const seconds = Number(event.target.value);
              if (Number.isInteger(seconds) && seconds >= 15 && seconds <= 600) setData(current => ({ ...current, restDefault: seconds }));
              else event.target.value = String(data.restDefault);
            }} className="mt-2 block min-h-11 w-full rounded-xl bg-muted px-3" />
        </label>
      </section>
      <section className={card}>
        <h3 className="font-semibold">Install on iPhone</h3>
        <p className="mt-2 text-sm text-muted-foreground">In Safari tap Share → Add to Home Screen. After the app finishes loading online, it can open offline. Rest deadlines refresh when you return. Background audio and notifications depend on the browser.</p>
      </section>
      <button onClick={() => confirm("Erase ALL workouts and body logs on this device? This cannot be undone.") && setData(defaultData())} className="min-h-14 w-full rounded-xl border border-destructive/50 font-semibold text-destructive">Erase all data</button>
      <p className="px-1 text-center text-xs text-muted-foreground">Core: {CORE.map((c) => c.name).join(", ")} · GYM 60</p>
    </div>
  );
}