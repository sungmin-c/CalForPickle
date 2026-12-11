import { useEffect, useState } from "preact/hooks";
import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_DIARY_WRITER } from "../agentGuide";
import { diaryDate, parseDiary } from "../diary";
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

const errorText = (e: string) => (e.startsWith("GitHub 401") ? tr.reauth : tr.unreachable(e));

/** The page of the diary window (lib.rs diary_show). Read only, straight from the repo.
 *  ponytail: no local copy, so offline shows an error; cache next to data/ if that starts to hurt. */
export function DiaryApp() {
  const [list, setList] = useState<List>({ state: "loading" });
  const [picked, setPicked] = useState("");
  const [tries, setTries] = useState(0);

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

  const retry = <button type="button" onClick={() => setTries(tries + 1)}>{tr.retry}</button>;
  if (list.state === "loading") return <main class="diary solo"><p role="status">{tr.loading}</p></main>;
  if (list.state === "offline") return <main class="diary solo"><p>{tr.diaryConnect}</p></main>;
  if (list.state === "error") return <main class="diary solo"><p class="error" role="alert">{errorText(list.error)}</p>{retry}</main>;
  if (!list.entries.length) return <main class="diary solo"><p>{tr.diaryNone(list.writer)}</p>{retry}</main>;

  const entry = list.entries.find((e) => e.date === picked) ?? list.entries[0];
  return (
    <main class="diary">
      <nav aria-label={tr.diaryDates}>
        <ul>
          {list.entries.map((e) => (
            <li key={e.date}>
              <button type="button" aria-current={e === entry ? "date" : undefined} onClick={() => setPicked(e.date)}>{longDate(e.date)}</button>
            </li>
          ))}
        </ul>
      </nav>
      {/* key: a new day starts at the top, with its own loading state */}
      <Day key={entry.path} remote={list.remote} entry={entry} />
    </main>
  );
}

function Day({ remote, entry }: { remote: Remote; entry: Entry }) {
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
    return blocks.map((b, i) => {
      if (b.kind === "ul") return <ul key={i}>{b.items.map((t, j) => <li key={j}>{t}</li>)}</ul>;
      if (b.kind === "p") return <p key={i}>{b.text}</p>;
      const H = `h${Math.max(2, b.level)}` as "h2";
      return <H key={i}>{b.text}</H>;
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
