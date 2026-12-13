import { invoke } from "@tauri-apps/api/core";
import { Fragment } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { tr, type Lang } from "../i18n";
import { Modal } from "./Dialogs";
import { DEFAULT_DIARY_WRITER } from "../agentGuide";
import { isWriterName, MIN_OPACITY, type Settings } from "./prefs";
import { checkLock, LOCK_FILE, makeLock, MIN_PASSWORD, parseLock } from "../diaryLock";
import { tauriLocal } from "../sync";

const NAME = /^[A-Za-z0-9._-]+$/; // same rule as the Rust side

export function SettingsDialog(p: {
  settings: Settings;
  live: boolean;
  hasToken: boolean;
  unsynced: boolean;
  unpushed: number;
  onConnect: (s: Settings, token: string) => Promise<void>;
  /** Waits for the device-flow approval started here, then connects. */
  onGithubLogin: () => Promise<void>;
  onDisconnect: () => Promise<void>;
  onClearLocal: () => Promise<void>;
  onAutostart: (v: boolean) => void;
  onLang: (l: Lang) => void;
  onCellPopover: (v: boolean) => void;
  onDiaryWriter: (name: string) => Promise<void>;
  /** `save` is false while dragging (preview only) and true when the value is committed. */
  onOpacity: (v: number, save: boolean) => void;
  onClose: () => void;
}) {
  const [owner, setOwner] = useState(p.settings.owner ?? "");
  const [repo, setRepo] = useState(p.settings.repo ?? "");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const writer = p.settings.diaryWriter ?? DEFAULT_DIARY_WRITER;
  const PRESETS = [DEFAULT_DIARY_WRITER, "Muse"];
  const [otherWriter, setOtherWriter] = useState(PRESETS.includes(writer) ? null : writer); // null: a preset is chosen
  const pickWriter = (name: string) => {
    if (!isWriterName(name)) return setMsg(tr.badWriter);
    setMsg("");
    void p.onDiaryWriter(name).catch((e) => setMsg(tr.failed(String(e))));
  };
  const [device, setDevice] = useState<{ user_code: string; verification_uri: string } | null>(null);
  const loginRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const clearRef = useRef<HTMLButtonElement>(null);
  const firstRender = useRef(true);
  // The button that was pressed disappears, so focus moves with the swap (autoFocus only works on dialog open).
  useEffect(() => {
    if (firstRender.current) return void (firstRender.current = false);
    (confirmClear ? cancelRef : clearRef).current?.focus();
  }, [confirmClear]);
  const deviceShown = useRef(false);
  useEffect(() => {
    if (deviceShown.current === !!device) return; // not on open
    deviceShown.current = !!device;
    (device ? openRef : loginRef).current?.focus();
  }, [!!device]);
  // Closing the dialog mid-login stops the polling in Rust.
  useEffect(() => () => void invoke("gh_device_cancel").catch(() => {}), []);

  // Diary password (diaryLock.ts). Changing or turning it off needs the current one.
  const [hasLock, setHasLock] = useState<boolean | null>(null);
  const [cur, setCur] = useState("");
  const [pw1, setPw1] = useState("");
  const [pw2, setPw2] = useState("");
  const [lockBusy, setLockBusy] = useState(false);
  const [lockMsg, setLockMsg] = useState("");
  useEffect(() => void tauriLocal.read(LOCK_FILE).then((t) => setHasLock(!!parseLock(t)), (e) => setLockMsg(tr.failed(String(e)))), []);
  const saveLock = async (remove: boolean) => {
    setLockMsg("");
    if (!remove && [...pw1.normalize("NFC")].length < MIN_PASSWORD) return setLockMsg(tr.lockShort(MIN_PASSWORD));
    if (!remove && pw1.normalize("NFC") !== pw2.normalize("NFC")) return setLockMsg(tr.lockMismatch);
    setLockBusy(true);
    try {
      const lock = parseLock(await tauriLocal.read(LOCK_FILE)); // the diary window may have removed it meanwhile
      if (lock && !(await checkLock(cur, lock))) return setLockMsg(tr.lockWrong);
      await tauriLocal.write(LOCK_FILE, remove ? "null\n" : JSON.stringify(await makeLock(pw1)) + "\n");
      setLockMsg(remove ? tr.lockRemoved : lock ? tr.lockChanged : tr.lockSaved);
      setHasLock(!remove);
      setCur("");
      setPw1("");
      setPw2("");
    } catch (e) {
      setLockMsg(tr.failed(String(e)));
    } finally {
      setLockBusy(false);
    }
  };

  const run = async (fn: () => Promise<void>, done: string) => {
    setBusy(true);
    setMsg("");
    try {
      await fn();
      setMsg(done);
    } catch (e) {
      setMsg(tr.failed(String(e)));
    } finally {
      setBusy(false);
    }
  };

  const login = async () => {
    setBusy(true);
    setMsg("");
    try {
      setDevice(await invoke("gh_device_start"));
      await p.onGithubLogin();
      setMsg(tr.connectedMsg);
    } catch (e) {
      const known: Record<string, string> = {
        cancelled: "", expired_token: tr.codeExpired, access_denied: tr.loginDenied, public_repo: tr.publicRepo,
      };
      setMsg(known[String(e)] ?? tr.failed(String(e)));
    } finally {
      setDevice(null);
      setBusy(false);
    }
  };

  const copyCode = (code: string) =>
    navigator.clipboard.writeText(code).then(() => setMsg(tr.codeCopied), (e) => setMsg(tr.failed(String(e))));

  const connect = (ev: SubmitEvent) => {
    ev.preventDefault();
    if (!NAME.test(owner) || !NAME.test(repo)) return setMsg(tr.badName);
    if (!token && !p.hasToken) return setMsg(tr.needToken);
    const t = token;
    setToken(""); // the token never stays in UI state after it is handed to Credential Manager
    void run(() => p.onConnect({ ...p.settings, owner, repo }, t), tr.connectedMsg);
  };

  return (
    <Modal title={tr.settings} onClose={p.onClose}>
      {/* Both languages in the label, so it can be found whichever one is showing. */}
      {/* Buttons, not a <select>: pinned, clicks arrive as script events (desktop.rs), which never open a native dropdown. */}
      <section class="field">
        <span id="set-lang" class="legend">{tr.language}</span>
        <div class="seg" role="group" aria-labelledby="set-lang">
          {([["ko", "한국어"], ["en", "English"]] as [Lang, string][]).map(([v, l]) => (
            <button key={v} type="button" lang={v} aria-pressed={p.settings.lang === v} onClick={() => p.onLang(v)}>{l}</button>
          ))}
        </div>
      </section>

      <section aria-labelledby="set-gh">
        <h3 id="set-gh">{tr.github}</h3>
        <p class="note">
          {p.live ? tr.connected(`${p.settings.owner}/${p.settings.repo}`) : tr.localOnly}
          {!p.live && p.unpushed > 0 && tr.unpushedOnConnect(p.unpushed)}
        </p>
        {device ? (
          <div class="device" role="group" aria-labelledby="device-step">
            <p id="device-step" class="note">{tr.deviceStep}</p>
            <output class="device-code">{device.user_code}</output>
            <p class="note">{device.verification_uri}</p>
            <div class="actions">
              <button type="button" onClick={() => void invoke("gh_device_cancel").then(() => setDevice(null))}>{tr.cancel}</button>
              <button type="button" onClick={() => copyCode(device.user_code)}>{tr.copyCode}</button>
              <button type="button" class="primary" ref={openRef}
                onClick={() => invoke("gh_device_open").catch((e) => setMsg(tr.failed(String(e))))}>{tr.openGithub}</button>
            </div>
          </div>
        ) : (
          <div class="actions">
            {p.hasToken && (
              <button type="button" disabled={busy}
                onClick={() => run(p.onDisconnect, tr.disconnectedMsg)}>
                {tr.disconnect}
              </button>
            )}
            <button type="button" class="primary" ref={loginRef} disabled={busy} onClick={login}>{tr.githubLogin}</button>
          </div>
        )}
        <p class="note">{tr.oauthHint}</p>
        <details>
          <summary>{tr.manualToken}</summary>
          <form onSubmit={connect}>
            <div class="row">
              <div class="field">
                <label for="set-owner">owner</label>
                <input id="set-owner" value={owner} onInput={(e) => setOwner(e.currentTarget.value.trim())}
                  autocomplete="off" spellcheck={false} />
              </div>
              <div class="field">
                <label for="set-repo">repo</label>
                <input id="set-repo" value={repo} onInput={(e) => setRepo(e.currentTarget.value.trim())}
                  autocomplete="off" spellcheck={false} />
              </div>
            </div>
            <div class="field">
              <label for="set-token">{tr.token}{p.hasToken && tr.tokenSaved}</label>
              <input id="set-token" type="password" value={token} onInput={(e) => setToken(e.currentTarget.value)}
                autocomplete="off" spellcheck={false} aria-describedby="set-token-hint"
                placeholder={p.hasToken ? tr.tokenPlaceholder : ""} />
              <p id="set-token-hint" class="note">{tr.tokenHint}</p>
            </div>
            <div class="actions">
              <button type="submit" class="primary" disabled={busy}>{tr.connect}</button>
            </div>
          </form>
        </details>
      </section>

      <section aria-labelledby="set-agent">
        <h3 id="set-agent">{tr.agents}</h3>
        <span id="set-writer" class="legend">{tr.diaryWriter}</span>
        <div class="seg" role="group" aria-labelledby="set-writer" aria-describedby="set-writer-hint">
          {PRESETS.map((n) => (
            <button key={n} type="button" aria-pressed={otherWriter === null && writer === n}
              onClick={() => (setOtherWriter(null), pickWriter(n))}>{n}</button>
          ))}
          <button type="button" aria-pressed={otherWriter !== null} onClick={() => setOtherWriter(otherWriter ?? "")}>
            {tr.diaryWriterOther}
          </button>
        </div>
        {otherWriter !== null && (
          <div class="field">
            <label for="set-writer-name">{tr.diaryWriter}</label>
            <input id="set-writer-name" value={otherWriter} maxLength={40} autocomplete="off" spellcheck={false}
              onInput={(e) => setOtherWriter(e.currentTarget.value)}
              onChange={(e) => pickWriter(e.currentTarget.value.trim())} />
          </div>
        )}
        <p id="set-writer-hint" class="note">{tr.diaryWriterHint}</p>
        <div class="field">
          <label for="set-prompt">{tr.setupPrompt}</label>
          {p.live ? (
            <Fragment>
              <textarea id="set-prompt" readOnly rows={5} aria-describedby="set-prompt-hint"
                value={tr.agentPrompt(`${p.settings.owner}/${p.settings.repo}`)} />
              <p id="set-prompt-hint" class="note">{tr.setupPromptHint}</p>
              <div class="actions">
                <button type="button" onClick={() => navigator.clipboard
                  .writeText(tr.agentPrompt(`${p.settings.owner}/${p.settings.repo}`))
                  .then(() => setMsg(tr.promptCopied), (e) => setMsg(tr.failed(String(e))))}>{tr.copyPrompt}</button>
              </div>
            </Fragment>
          ) : <p class="note">{tr.setupNeedsRepo}</p>}
        </div>
      </section>

      {hasLock !== null && (
        <section aria-labelledby="set-lock">
          <h3 id="set-lock">{tr.diaryLock}</h3>
          <p class="note">{hasLock ? tr.lockOn : tr.lockOff}</p>
          <form onSubmit={(e) => (e.preventDefault(), void saveLock(false))}>
            {hasLock && (
              <div class="field">
                <label for="set-lock-cur">{tr.lockCurrent}</label>
                <input id="set-lock-cur" type="password" value={cur} autocomplete="current-password"
                  onInput={(e) => setCur(e.currentTarget.value)} />
              </div>
            )}
            <div class="row">
              <div class="field">
                <label for="set-lock-new">{tr.lockNew}</label>
                <input id="set-lock-new" type="password" value={pw1} autocomplete="new-password"
                  onInput={(e) => setPw1(e.currentTarget.value)} />
              </div>
              <div class="field">
                <label for="set-lock-again">{tr.lockConfirm}</label>
                <input id="set-lock-again" type="password" value={pw2} autocomplete="new-password"
                  onInput={(e) => setPw2(e.currentTarget.value)} />
              </div>
            </div>
            <div class="actions">
              {hasLock && (
                <button type="button" disabled={lockBusy || !cur} onClick={() => void saveLock(true)}>{tr.lockRemove}</button>
              )}
              <button type="submit" class="primary" disabled={lockBusy || (hasLock && !cur)}>
                {lockBusy ? tr.lockChecking : hasLock ? tr.lockChange : tr.lockSet}
              </button>
            </div>
          </form>
          <p class="note" role="status">{lockMsg}</p>
          <p class="note">{tr.lockNote}{hasLock && ` ${tr.lockForgotNote}`}</p>
        </section>
      )}

      <section aria-labelledby="set-win">
        <h3 id="set-win">{tr.window}</h3>
        <label class="check">
          <input type="checkbox" checked={p.settings.autostart} onChange={(e) => p.onAutostart(e.currentTarget.checked)} />
          {tr.autostart}
          {!import.meta.env.PROD && tr.devNoAutostart}
        </label>
        <div class="field">
          <label for="set-opacity">{tr.opacity(p.settings.opacity)}</label>
          <input id="set-opacity" type="range" min={MIN_OPACITY} max={100} step={1} value={p.settings.opacity}
            aria-describedby="set-opacity-hint"
            onInput={(e) => p.onOpacity(Number(e.currentTarget.value), false)}
            onChange={(e) => p.onOpacity(Number(e.currentTarget.value), true)} />
          <p id="set-opacity-hint" class="note">{tr.opacityHint}</p>
        </div>
        <p class="note">{tr.trayNote}</p>
      </section>

      <section class="field">
        <span id="set-cell" class="legend">{tr.cellMemo}</span>
        <div class="seg" role="group" aria-labelledby="set-cell" aria-describedby="set-cell-hint">
          {([[false, tr.cellMemoDialog], [true, tr.cellMemoPopover]] as [boolean, string][]).map(([v, l]) => (
            <button key={String(v)} type="button" aria-pressed={!!p.settings.cellPopover === v} onClick={() => p.onCellPopover(v)}>{l}</button>
          ))}
        </div>
        <p id="set-cell-hint" class="note">{tr.cellMemoHint}</p>
      </section>

      <section aria-labelledby="set-local">
        <h3 id="set-local">{tr.localCopy}</h3>
        <p class="note">{tr.localCopyNote}</p>
        {!confirmClear ? (
          <button type="button" class="danger" ref={clearRef} onClick={() => setConfirmClear(true)}>
            {tr.clearLocal}
          </button>
        ) : (
          <div class="confirm" role="group" aria-labelledby="clear-q">
            <p id="clear-q">
              {p.live ? tr.clearLive : tr.clearOffline}
              {p.live && p.unsynced && tr.clearUnsynced}
            </p>
            <div class="actions">
              <button type="button" ref={cancelRef} onClick={() => setConfirmClear(false)}>{tr.cancel}</button>
              <button type="button" class="danger" disabled={busy}
                onClick={() => run(async () => (await p.onClearLocal(), setConfirmClear(false)), tr.clearedMsg)}>
                {tr.delete}
              </button>
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="set-keys">
        <h3 id="set-keys">{tr.keyboard}</h3>
        <dl class="keys">
          {tr.keys.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}
        </dl>
      </section>

      <p class="note" role="status">{msg}</p>
      <div class="actions">
        <button type="button" onClick={p.onClose}>{tr.closeButton}</button>
      </div>
    </Modal>
  );
}
