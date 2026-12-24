import { useEffect, useRef, useState } from "preact/hooks";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { appendedPart, checkOf, dayPath, diaryDate, diaryText, groupByMonth, joinDiary, matchDiary, parseDiary, splitFront, splitMatches, toggleCheck } from "../diary";
import { checkLock, LOCK_FILE, mustAsk, parseLock, type DiaryLock } from "../diaryLock";
import { setLang, tr } from "../i18n";
import { tauriLocal, tauriRemote, type Remote } from "../sync";
import { longDate, today } from "./dates";
import { DiaryLockForm } from "./DiaryLockForm";
import { usePhotos, type Repo } from "./DiaryPhotos";
import { Modal } from "./Dialogs";
import { Gear } from "./icons";
import { normalizeSettings } from "./prefs";

interface Entry { date: string; path: string }
type List =
  | { state: "loading" }
  | { state: "offline" }
  | { state: "error"; error: string }
  | { state: "ok"; remote: Remote; gh: Repo; entries: Entry[] };
type Gate =
  | { state: "loading" }
  | { state: "error"; error: string }
  | { state: "locked"; lock: DiaryLock; owner: string }
  | { state: "cleared" }
  | { state: "open" };

const errorText = (e: string) => (e === "public_repo" ? tr.publicNow : e.startsWith("GitHub 401") ? tr.reauth : tr.unreachable(e));

/** The page of the diary window (lib.rs diary_show). Asks the password first when one is set (diaryLock.ts):
 *  every time the window opens (it is destroyed on close), or once a day. Nothing is fetched before it opens. */
export function DiaryApp() {
  const [gate, setGate] = useState<Gate>({ state: "loading" });
  const [tries, setTries] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  useEffect(() => {
    void (async () => {
      setGate({ state: "loading" });
      try {
        const s = normalizeSettings(await tauriLocal.read("settings.json"));
        setLang(s.lang);
        const lock = parseLock(await tauriLocal.read(LOCK_FILE));
        setGate(lock && mustAsk(lock, today()) ? { state: "locked", lock, owner: s.owner ?? "" } : { state: "open" });
      } catch (e) {
        setGate({ state: "error", error: String(e) });
      }
    })();
  }, [tries]);

  if (gate.state === "loading") return <main class="diary solo"><p role="status">{tr.loading}</p></main>;
  if (gate.state === "error")
    return (
      <main class="diary solo">
        <p class="error" role="alert">{tr.failed(gate.error)}</p>
        <button type="button" onClick={() => setTries(tries + 1)}>{tr.retry}</button>
      </main>
    );
  if (gate.state === "locked")
    return <Unlock lock={gate.lock} owner={gate.owner} onOpen={() => setGate({ state: "open" })} onCleared={() => setGate({ state: "cleared" })} />;
  if (gate.state === "cleared")
    return (
      <main class="diary solo">
        <p role="status">{tr.lockCleared}</p>
        <button type="button" class="primary" autoFocus onClick={() => setGate({ state: "open" })}>{tr.openDiary}</button>
      </main>
    );
  return (
    <>
      <Diaries />
      <button type="button" class="icon diary-gear" aria-label={tr.diarySettings} aria-haspopup="dialog"
        onClick={() => setShowSettings(true)}><Gear /></button>
      {showSettings && (
        <Modal title={tr.diarySettings} onClose={() => setShowSettings(false)}>
          <DiaryLockForm />
          <div class="actions">
            <button type="button" onClick={() => setShowSettings(false)}>{tr.diaryClose}</button>
          </div>
        </Modal>
      )}
    </>
  );
}

function Unlock(p: { lock: DiaryLock; owner: string; onOpen: () => void; onCleared: () => void }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [device, setDevice] = useState<{ user_code: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const flow = useRef(0); // a cancelled login rejects later: only the latest one may touch the screen
  useEffect(() => () => void invoke("gh_device_cancel").catch(() => {}), []);

  const submit = async (ev: SubmitEvent) => {
    ev.preventDefault();
    if (busy || !pw) return;
    setBusy(true);
    setMsg("");
    const ok = await checkLock(pw, p.lock).catch(() => false);
    setBusy(false);
    if (ok) {
      // Remember today for "once a day"; if this write fails it simply asks again next time.
      if (p.lock.ask === "daily")
        await tauriLocal.write(LOCK_FILE, JSON.stringify({ ...p.lock, openedOn: today() }) + "\n").catch(() => {});
      return p.onOpen();
    }
    setPw("");
    setMsg(tr.lockWrong);
    input.current?.focus();
  };

  // Signing in as the repo owner proves the diary is theirs; oauth.rs gh_device_verify keeps no token.
  const forgot = async () => {
    if (!p.owner) return setMsg(tr.lockNoOwner);
    const me = ++flow.current;
    setMsg("");
    try {
      setDevice(await invoke("gh_device_start"));
      await invoke("gh_device_verify", { owner: p.owner });
      await tauriLocal.write(LOCK_FILE, "null\n");
      p.onCleared();
    } catch (e) {
      if (me !== flow.current) return;
      const known: Record<string, string> = {
        cancelled: "", expired_token: tr.lockExpired, access_denied: tr.loginDenied, other_account: tr.lockOtherAccount(p.owner),
      };
      setMsg(known[String(e)] ?? tr.failed(String(e)));
      setDevice(null);
    }
  };

  return (
    <main class="diary solo">
      {device ? (
        <div class="device" role="group" aria-labelledby="lock-step">
          <p id="lock-step" class="note">{tr.lockDeviceStep(p.owner)}</p>
          <output class="device-code">{device.user_code}</output>
          <div class="actions">
            <button type="button" onClick={() => void invoke("gh_device_cancel").then(() => (flow.current++, setDevice(null)))}>{tr.cancel}</button>
            <button type="button" onClick={() => navigator.clipboard.writeText(device.user_code)
              .then(() => setMsg(tr.codeCopied), (e) => setMsg(tr.failed(String(e))))}>{tr.copyCode}</button>
            <button type="button" class="primary" autoFocus
              onClick={() => invoke("gh_device_open").catch((e) => setMsg(tr.failed(String(e))))}>{tr.openGithub}</button>
          </div>
        </div>
      ) : (
        <form class="unlock" onSubmit={submit}>
          <div class="field">
            <label for="lock-pw">{tr.lockPassword}</label>
            <input id="lock-pw" ref={input} type="password" autoFocus value={pw} autocomplete="current-password"
              aria-describedby="lock-msg" onInput={(e) => setPw(e.currentTarget.value)} />
          </div>
          <div class="actions">
            <button type="button" onClick={forgot}>{tr.lockForgot}</button>
            <button type="submit" class="primary" disabled={busy || !pw}>{busy ? tr.lockChecking : tr.unlock}</button>
          </div>
        </form>
      )}
      <p id="lock-msg" class="note" role="status">{msg}</p>
    </main>
  );
}

/** Straight from the repo; today is always listed so it can be written.
 *  ponytail: no local copy, so offline shows an error; cache next to data/ if that starts to hurt. */
function Diaries() {
  const [list, setList] = useState<List>({ state: "loading" });
  const [picked, setPicked] = useState("");
  const [tries, setTries] = useState(0);
  const [q, setQ] = useState("");
  // Word search needs every body: fetched on the first search, kept in memory only (never written anywhere).
  const [texts, setTexts] = useState<{ byPath: Record<string, string>; done: number; failed: number } | null>(null);

  useEffect(() => {
    void (async () => {
      setList({ state: "loading" });
      try {
        const s = normalizeSettings(await tauriLocal.read("settings.json"));
        setLang(s.lang);
        if (!s.owner || !s.repo || !(await invoke<boolean>("secret_exists"))) return setList({ state: "offline" });
        const remote = tauriRemote(s.owner, s.repo);
        if (!(await remote.isPrivate!())) return setList({ state: "error", error: "public_repo" }); // same stop as sync.ts: nothing typed here may land in a public repo
        const years = (await remote.list("diary")).filter((f) => /^diary\/\d{4}$/.test(f.path));
        const files = (await Promise.all(years.map((y) => remote.list(y.path)))).flat();
        // A day is its text (.md), its photo places (.json), or both.
        const byDate = new Map<string, Entry>();
        for (const { path } of files) {
          const date = diaryDate(path);
          if (date && longDate(date)) byDate.set(date, { date, path: dayPath(path) });
        }
        const entries = [...byDate.values()];
        const t = today();
        if (!entries.some((e) => e.date === t)) entries.push({ date: t, path: `diary/${t.slice(0, 4)}/${t.slice(5)}.md` });
        entries.sort((a, b) => b.date.localeCompare(a.date));
        setList({ state: "ok", remote, gh: { owner: s.owner, repo: s.repo }, entries });
      } catch (e) {
        setList({ state: "error", error: String(e) });
      }
    })();
  }, [tries]);

  useEffect(() => {
    if (!q.trim() || texts || list.state !== "ok") return;
    const { remote, entries } = list;
    const acc = { byPath: {} as Record<string, string>, done: 0, failed: 0 };
    setTexts({ ...acc });
    void (async () => {
      // ponytail: 6 requests at a time, one GitHub call per entry; a search index in the repo if years of entries get slow.
      for (let i = 0; i < entries.length; i += 6) {
        await Promise.all(entries.slice(i, i + 6).map(async (e) => {
          try {
            const f = await remote.get(e.path);
            acc.byPath[e.path] = f ? diaryText(f.text) : "";
          } catch {
            acc.failed++;
          }
          acc.done++;
        }));
        setTexts({ ...acc });
      }
    })();
  }, [q, list]);

  const retry = <button type="button" onClick={() => setTries(tries + 1)}>{tr.retry}</button>;
  if (list.state === "loading") return <main class="diary solo"><p role="status">{tr.loading}</p></main>;
  if (list.state === "offline") return <main class="diary solo"><p>{tr.diaryConnect}</p></main>;
  if (list.state === "error") return <main class="diary solo"><p class="error" role="alert">{errorText(list.error)}</p>{retry}</main>;

  const all = list.entries.length;
  const searching = !!q.trim();
  const loadingTexts = searching && (!texts || texts.done < all);
  const shown = list.entries.filter((e) => matchDiary(q, e.date, longDate(e.date), texts?.byPath[e.path]));
  const entry = shown.find((e) => e.date === picked) ?? shown[0];
  return (
    <main class="diary">
      <nav aria-label={tr.diaryDates}>
        <input type="search" class="search" aria-label={tr.diarySearch} placeholder={tr.diarySearchPlaceholder}
          value={q} spellcheck={false} onInput={(e) => setQ(e.currentTarget.value)} />
        {loadingTexts && <p class="note" role="status">{tr.diaryTexts(texts?.done ?? 0, all)}</p>}
        {searching && !loadingTexts && !!texts?.failed && <p class="note" role="status">{tr.diaryTextsFailed(texts.failed)}</p>}
        {/* Native details: the shown day's year and month start open, every group while searching. */}
        {groupByMonth(shown).map((y) => (
          <details key={y.year} open={searching || entry?.date.startsWith(y.year)}>
            <summary>{tr.monthTitle(`${y.year}-01-01`).year.trim()}</summary>
            {y.months.map((m) => (
              <details key={m.month} class="month" open={searching || entry?.date.startsWith(m.month)}>
                <summary>{tr.monthTitle(`${m.month}-01`).main}</summary>
                <ul>
                  {m.entries.map((e) => (
                    <li key={e.date}>
                      <button type="button" aria-current={e === entry ? "date" : undefined} onClick={() => setPicked(e.date)}>{longDate(e.date)}</button>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </details>
        ))}
      </nav>
      {/* key: a new day starts at the top, with its own loading state */}
      {entry ? (
        <Day key={entry.path} remote={list.remote} gh={list.gh} entry={entry} q={q} />
      ) : (
        <article><p role="status">{loadingTexts ? tr.loading : tr.diaryNoMatch(q.trim())}</p></article>
      )}
    </main>
  );
}

type Known = { text: string; sha?: string };
type Saving =
  | { state: "idle" | "saving" | "saved" }
  | { state: "error"; error: string }
  | { state: "conflict"; theirs: Known };

/** One day's page. Saved text shows read-only, ticking its checkboxes included; new words go in the lined box below
 *  and save a second after typing stops. Rewriting saved text (an agent's or one's own) asks the password first.
 *  Each save sends the sha last read: if the file moved meanwhile, an agent's append is taken in (AGENT_GUIDE.md
 *  section 8), any other change asks whose text wins. */
function Day({ remote, gh, entry, q }: { remote: Remote; gh: Repo; entry: Entry; q: string }) {
  const [loaded, setLoaded] = useState<"loading" | "ok" | { error: string }>("loading");
  const [tries, setTries] = useState(0);
  const [base, setBase] = useState(""); // saved text, shown read-only
  const [draft, setDraft] = useState(""); // new words below it
  const [body, setBody] = useState<string | null>(null); // the text under the front matter while rewriting, else null
  const [asking, setAsking] = useState<DiaryLock | null>(null);
  const [saving, setSaving] = useState<Saving>({ state: "idle" });
  const [note, setNote] = useState("");
  const [kick, setKick] = useState(0);
  const known = useRef<Known>({ text: "" }); // the repo's text and sha, as last read or written
  const busy = useRef<Promise<void> | null>(null);
  const warned = useRef(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const photos = usePhotos({ remote, gh, md: entry.path, page, explain: errorText });

  const front = splitFront(base)[0];
  const text = body !== null ? front + body : draft.trim() ? joinDiary(base, draft) : base;
  const latest = useRef(text);
  latest.current = text;

  useEffect(() => {
    setLoaded("loading");
    remote.get(entry.path).then(
      (f) => {
        known.current = { text: f?.text ?? "", sha: f?.sha };
        setBase(known.current.text);
        setDraft("");
        setBody(null);
        setSaving({ state: "idle" });
        setLoaded("ok");
      },
      (e) => setLoaded({ error: String(e) }),
    );
  }, [tries]);

  // Reads refs only, so the close handler registered on the first render still sends the latest words.
  const save = async () => {
    const mine = latest.current;
    if (mine === known.current.text) return;
    setSaving({ state: "saving" });
    try {
      const r = await remote.put(entry.path, mine, known.current.sha);
      if (r.kind === "ok") {
        known.current = { text: mine, sha: r.sha };
        setSaving({ state: "saved" });
      } else {
        const f = await remote.get(entry.path);
        const theirs = { text: f?.text ?? "", sha: f?.sha };
        const extra = appendedPart(known.current.text, theirs.text);
        if (extra === null) return setSaving({ state: "conflict", theirs });
        // An agent appended: its words go above the ones still being typed, then this saves again on the new sha.
        known.current = theirs;
        if (extra.trim()) {
          setBase((b) => joinDiary(b, extra));
          setBody((b) => (b === null ? b : joinDiary(b, extra)));
        }
        setSaving({ state: "idle" });
      }
      setKick((k) => k + 1); // words typed during the save
    } catch (e) {
      setSaving({ state: "error", error: String(e) });
    }
  };
  const flush = () => (busy.current ??= save().finally(() => (busy.current = null)));

  useEffect(() => {
    if (loaded !== "ok" || text === known.current.text || saving.state === "conflict") return;
    const t = setTimeout(() => void flush(), 1000);
    return () => clearTimeout(t);
  }, [text, kick, loaded]);

  // Closing waits up to 5 s for the last words. Still unsaved (offline, conflict): the first close is refused so the
  // message stays on screen; a second close goes through.
  useEffect(() => {
    const un = getCurrentWindow().onCloseRequested(async (ev) => {
      await Promise.race([Promise.all([flush().then(flush), photos.chain.current]), new Promise((r) => setTimeout(r, 5000))]);
      if ((latest.current !== known.current.text || photos.busy.current > 0) && !warned.current) {
        warned.current = true;
        ev.preventDefault();
      }
    });
    return () => {
      void un.then((f) => f());
      void flush(); // another day was picked
    };
  }, []);

  const beginEdit = () => {
    setAsking(null);
    setBase(text);
    setBody(splitFront(text)[1]);
    setDraft("");
  };
  const startEdit = () => {
    setNote("");
    tauriLocal.read(LOCK_FILE).then((t) => {
      const lock = parseLock(t);
      lock ? setAsking(lock) : beginEdit();
    }, (e) => setNote(tr.failed(String(e))));
  };
  // After the password dialog has closed and put focus back on the button.
  useEffect(() => void (body !== null && area.current?.focus()), [body !== null]);

  const endEdit = () => {
    setBase(text);
    setBody(null);
  };

  if (loaded === "loading") return <article><p role="status">{tr.loading}</p></article>;
  if (loaded !== "ok")
    return (
      <article>
        <p class="error" role="alert">{errorText(loaded.error)}</p>
        <button type="button" onClick={() => setTries(tries + 1)}>{tr.retry}</button>
      </article>
    );

  const lit = (t: string) => splitMatches(t, q).map((part, k) => (k % 2 ? <mark key={k}>{part}</mark> : part));
  let box = -1; // checkbox number, in toggleCheck's order
  const saved = parseDiary(base).map((b, i) => {
    if (b.kind === "p") return <p key={i}>{lit(b.text)}</p>;
    if (b.kind === "h") {
      const H = `h${Math.max(2, b.level)}` as "h2";
      return <H key={i}>{lit(b.text)}</H>;
    }
    return (
      <ul key={i}>
        {b.items.map((t, j) => {
          const c = checkOf(t);
          if (!c) return <li key={j}>{lit(t)}</li>;
          const n = ++box;
          return (
            <li key={j} class="check">
              <label>
                <input type="checkbox" checked={c.done} onChange={() => setBase((s) => toggleCheck(s, n))} />
                {lit(c.text)}
              </label>
            </li>
          );
        })}
      </ul>
    );
  });
  const status =
    note ||
    (saving.state === "saving" ? tr.diarySaving : saving.state === "error" ? tr.diarySaveFailed(errorText(saving.error))
      : photos.status || (saving.state === "saved" ? tr.diarySaved : ""));
  const editing = body !== null;
  // Focusable so the arrow and page keys can scroll it.
  return (
    <article tabIndex={0}
      onPaste={(ev) => {
        const files = [...(ev.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (files.length) (ev.preventDefault(), void photos.add(files));
      }}
      onDragOver={(ev) => ev.dataTransfer?.types.includes("Files") && ev.preventDefault()}
      onDrop={(ev) => {
        if (!ev.dataTransfer?.files.length) return;
        ev.preventDefault();
        void photos.add([...ev.dataTransfer.files], ev.clientX, ev.clientY);
      }}>
      <header class="day-head">
        <h1>{longDate(entry.date)}</h1>
        <span class="note" role="status">{status}</span>
        {saving.state === "error" && <button type="button" onClick={() => void flush()}>{tr.retry}</button>}
        <button type="button" onClick={() => pick.current?.click()}>{tr.diaryPhotoAdd}</button>
        <input ref={pick} type="file" accept="image/*" multiple hidden onChange={(ev) => {
          void photos.add([...(ev.currentTarget.files ?? [])]);
          ev.currentTarget.value = "";
        }} />
        {editing ? (
          <button type="button" onClick={endEdit}>{tr.diaryEditDone}</button>
        ) : (
          !!base.trim() && <button type="button" onClick={startEdit}>{tr.diaryEdit}</button>
        )}
      </header>
      <div class="page" ref={page}>
      {saving.state === "conflict" && (
        <div class="conflict" role="alert">
          <p>{tr.diaryConflict}</p>
          <div class="actions">
            <button type="button" onClick={() => setTries(tries + 1)}>{tr.diaryTakeTheirs}</button>
            <button type="button" class="primary" onClick={() => {
              known.current = saving.theirs;
              setSaving({ state: "idle" });
              void flush();
            }}>{tr.diaryKeepMine}</button>
          </div>
        </div>
      )}
      {!editing && saved}
      <textarea ref={area} class="write" value={editing ? body : draft} spellcheck={false}
        aria-label={editing ? tr.diaryEditTitle : base.trim() ? tr.diaryWriteMore : tr.diaryWrite}
        placeholder={editing ? undefined : tr.diaryWriteHere}
        onInput={(e) => (editing ? setBody : setDraft)(e.currentTarget.value)} />
      {photos.layer}
      </div>
      {asking && <EditPassword lock={asking} onOk={beginEdit} onClose={() => setAsking(null)} />}
    </article>
  );
}

/** Asked every time saved text is rewritten, whatever the window's "once a day" setting. */
function EditPassword(p: { lock: DiaryLock; onOk: () => void; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const submit = async (ev: SubmitEvent) => {
    ev.preventDefault();
    if (busy || !pw) return;
    setBusy(true);
    const ok = await checkLock(pw, p.lock).catch(() => false);
    setBusy(false);
    if (ok) return p.onOk();
    setPw("");
    setMsg(tr.lockWrong);
  };
  return (
    <Modal title={tr.diaryEditTitle} onClose={p.onClose}>
      <form class="unlock" onSubmit={submit}>
        <p id="edit-note" class="note">{tr.diaryEditNote}</p>
        <div class="field">
          <label for="edit-pw">{tr.lockPassword}</label>
          <input id="edit-pw" type="password" autoFocus value={pw} autocomplete="current-password"
            aria-describedby="edit-note edit-msg" onInput={(e) => setPw(e.currentTarget.value)} />
        </div>
        <p id="edit-msg" class="note" role="status">{msg}</p>
        <div class="actions">
          <button type="button" onClick={p.onClose}>{tr.cancel}</button>
          <button type="submit" class="primary" disabled={busy || !pw}>{busy ? tr.lockChecking : tr.diaryEdit}</button>
        </div>
      </form>
    </Modal>
  );
}
