import { useEffect, useState } from "preact/hooks";
import { checkLock, LOCK_FILE, makeLock, MIN_PASSWORD, parseLock, type Ask, type DiaryLock } from "../diaryLock";
import { tr } from "../i18n";
import { tauriLocal } from "../sync";
import { today } from "./dates";

/** The diary password section of the diary window's settings (diaryLock.ts). Any change to a set password needs it first. */
export function DiaryLockForm() {
  const [hasLock, setHasLock] = useState<boolean | null>(null);
  const [ask, setAsk] = useState<Ask>("always");
  const [cur, setCur] = useState("");
  const [pw1, setPw1] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => void tauriLocal.read(LOCK_FILE).then((t) => {
    const lock = parseLock(t);
    setHasLock(!!lock);
    setAsk(lock?.ask ?? "always");
  }, (e) => setMsg(tr.failed(String(e)))), []);

  const save = async (remove: boolean) => {
    setMsg("");
    const newPw = !remove && (!hasLock || !!pw1);
    if (newPw && [...pw1.normalize("NFC")].length < MIN_PASSWORD) return setMsg(tr.lockShort(MIN_PASSWORD));
    if (newPw && pw1.normalize("NFC") !== pw2.normalize("NFC")) return setMsg(tr.lockMismatch);
    setBusy(true);
    try {
      const lock = parseLock(await tauriLocal.read(LOCK_FILE)); // another window may have changed it meanwhile
      if (lock && !(await checkLock(cur, lock))) return setMsg(tr.lockWrong);
      if (!lock && !newPw) return setMsg(tr.lockGone); // removed elsewhere while this was open: nothing to keep
      const base = newPw ? await makeLock(pw1) : { salt: lock!.salt, hash: lock!.hash, iter: lock!.iter };
      // Already open now, so "once a day" counts today as asked.
      const next: DiaryLock = ask === "daily" ? { ...base, ask, openedOn: today() } : base;
      await tauriLocal.write(LOCK_FILE, remove ? "null\n" : JSON.stringify(next) + "\n");
      setMsg(remove ? tr.lockRemoved : !newPw ? tr.lockAskSaved : lock ? tr.lockChanged : tr.lockSaved);
      setHasLock(!remove);
      if (remove) setAsk("always");
      setCur("");
      setPw1("");
      setPw2("");
    } catch (e) {
      setMsg(tr.failed(String(e)));
    } finally {
      setBusy(false);
    }
  };

  if (hasLock === null) return <p class="note" role="status">{msg || tr.loading}</p>;
  return (
    <section aria-labelledby="lock-title">
      <h3 id="lock-title">{tr.diaryLock}</h3>
      <p class="note">{hasLock ? tr.lockOn(ask === "daily") : tr.lockOff}</p>
      <form onSubmit={(e) => (e.preventDefault(), void save(false))}>
        <div class="field">
          <span id="lock-ask" class="legend">{tr.lockAsk}</span>
          <div class="seg" role="group" aria-labelledby="lock-ask">
            {([["always", tr.lockAskAlways], ["daily", tr.lockAskDaily]] as [Ask, string][]).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={ask === v} onClick={() => setAsk(v)}>{l}</button>
            ))}
          </div>
        </div>
        {hasLock && (
          <div class="field">
            <label for="lock-cur">{tr.lockCurrent}</label>
            <input id="lock-cur" type="password" value={cur} autocomplete="current-password"
              onInput={(e) => setCur(e.currentTarget.value)} />
          </div>
        )}
        <div class="row">
          <div class="field">
            <label for="lock-new">{tr.lockNew}</label>
            <input id="lock-new" type="password" value={pw1} autocomplete="new-password"
              aria-describedby={hasLock ? "lock-new-hint" : undefined} onInput={(e) => setPw1(e.currentTarget.value)} />
          </div>
          <div class="field">
            <label for="lock-again">{tr.lockConfirm}</label>
            <input id="lock-again" type="password" value={pw2} autocomplete="new-password"
              onInput={(e) => setPw2(e.currentTarget.value)} />
          </div>
        </div>
        {hasLock && <p id="lock-new-hint" class="note">{tr.lockNewHint}</p>}
        <div class="actions">
          {hasLock && <button type="button" disabled={busy || !cur} onClick={() => void save(true)}>{tr.lockRemove}</button>}
          <button type="submit" class="primary" disabled={busy || (!!hasLock && !cur)}>
            {busy ? tr.lockChecking : hasLock ? tr.lockSave : tr.lockSet}
          </button>
        </div>
      </form>
      <p class="note" role="status">{msg}</p>
      <p class="note">{tr.lockNote}{hasLock && ` ${tr.lockForgotNote}`}</p>
    </section>
  );
}
