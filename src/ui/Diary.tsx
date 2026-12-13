import { useEffect, useRef, useState } from "preact/hooks";
import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_DIARY_WRITER } from "../agentGuide";
import { diaryDate, diaryText, matchDiary, parseDiary, splitMatches } from "../diary";
import { checkLock, LOCK_FILE, parseLock, type DiaryLock } from "../diaryLock";
import { setLang, tr } from "../i18n";
import { tauriLocal, tauriRemote, type Remote } from "../sync";
import { longDate } from "./dates";
import { normalizeSettings } from "./prefs";

interface Entry { date: string; path: string }
type List =
  | { state: "loading" }
  | { state: "offline" }
  | { state: "error"; error: string }
  | { state: "ok"; remote: Remote; writer: string; entries: Entry[] };
type Gate =
  | { state: "loading" }
  | { state: "error"; error: string }
  | { state: "locked"; lock: DiaryLock; owner: string }
  | { state: "cleared" }
  | { state: "open" };

const errorText = (e: string) => (e.startsWith("GitHub 401") ? tr.reauth : tr.unreachable(e));

/** The page of the diary window (lib.rs diary_show). Asks the password first when one is set (diaryLock.ts);
 *  the window is destroyed on close, so it asks every time it opens. Nothing is fetched before it opens. */
export function DiaryApp() {
  const [gate, setGate] = useState<Gate>({ state: "loading" });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    void (async () => {
      setGate({ state: "loading" });
      try {
        const s = normalizeSettings(await tauriLocal.read("settings.json"));
        setLang(s.lang);
        const lock = parseLock(await tauriLocal.read(LOCK_FILE));
        setGate(lock ? { state: "locked", lock, owner: s.owner ?? "" } : { state: "open" });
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
  return <Diaries />;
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
    if (ok) return p.onOpen();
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

/** Read only, straight from the repo.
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
        const years = (await remote.list("diary")).filter((f) => /^diary\/\d{4}$/.test(f.path));
        const files = (await Promise.all(years.map((y) => remote.list(y.path)))).flat();
        const entries = files
          .flatMap(({ path }) => {
            const date = diaryDate(path);
            return date && longDate(date) ? [{ date, path }] : [];
          })
          .sort((a, b) => b.date.localeCompare(a.date));
        setList({ state: "ok", remote, writer: s.diaryWriter ?? DEFAULT_DIARY_WRITER, entries });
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
  if (!list.entries.length) return <main class="diary solo"><p>{tr.diaryNone(list.writer)}</p>{retry}</main>;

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
        <ul>
          {shown.map((e) => (
            <li key={e.date}>
              <button type="button" aria-current={e === entry ? "date" : undefined} onClick={() => setPicked(e.date)}>{longDate(e.date)}</button>
            </li>
          ))}
        </ul>
      </nav>
      {/* key: a new day starts at the top, with its own loading state */}
      {entry ? (
        <Day key={entry.path} remote={list.remote} entry={entry} q={q} />
      ) : (
        <article><p role="status">{loadingTexts ? tr.loading : tr.diaryNoMatch(q.trim())}</p></article>
      )}
    </main>
  );
}

function Day({ remote, entry, q }: { remote: Remote; entry: Entry; q: string }) {
  const [file, setFile] = useState<{ text: string | null } | { error: string } | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    setFile(null);
    remote.get(entry.path).then(
      (f) => setFile({ text: f?.text ?? null }),
      (e) => setFile({ error: String(e) }),
    );
  }, [tries]);

  const body = () => {
    if (!file) return <p role="status">{tr.loading}</p>;
    if ("error" in file)
      return (
        <>
          <p class="error" role="alert">{errorText(file.error)}</p>
          <button type="button" onClick={() => setTries(tries + 1)}>{tr.retry}</button>
        </>
      );
    if (file.text === null) return <p>{tr.diaryGone}</p>;
    const blocks = parseDiary(file.text);
    if (!blocks.length) return <p>{tr.diaryBlank}</p>;
    const lit = (t: string) => splitMatches(t, q).map((part, k) => (k % 2 ? <mark key={k}>{part}</mark> : part));
    return blocks.map((b, i) => {
      if (b.kind === "ul") return <ul key={i}>{b.items.map((t, j) => <li key={j}>{lit(t)}</li>)}</ul>;
      if (b.kind === "p") return <p key={i}>{lit(b.text)}</p>;
      const H = `h${Math.max(2, b.level)}` as "h2";
      return <H key={i}>{lit(b.text)}</H>;
    });
  };
  // Focusable so the arrow and page keys can scroll it.
  return (
    <article tabIndex={0}>
      <h1>{longDate(entry.date)}</h1>
      {body()}
    </article>
  );
}
