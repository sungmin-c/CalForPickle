import type { RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { invoke } from "@tauri-apps/api/core";
import { fitLong, layoutPath, layoutText, parseLayout, photoPath, placePhoto, sizePhoto, type Photo } from "../diary";
import { tr } from "../i18n";
import type { Remote } from "../sync";
import { Modal } from "./Dialogs";
import { Close } from "./icons";

export interface Repo { owner: string; repo: string }

/** Redrawn on a canvas, which drops EXIF (place, camera) after applying its rotation; long side 1600px, JPEG 0.85. */
async function shrink(file: Blob): Promise<{ url: string; ratio: number }> {
  const bmp = await createImageBitmap(file);
  const [w, h] = fitLong(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; // transparent PNG parts would turn black in a JPEG
  g.fillRect(0, 0, w, h);
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("toBlob");
  const url = await new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result as string);
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
  return { url, ratio: h / w };
}

const jpeg = (b64: string) => `data:image/jpeg;base64,${b64}`;

/** Photos on one day's page: placed anywhere over the text, moved and resized with the pointer on any day, no password
 *  (like ticking a checkbox). Files go to diary/YYYY/MM-DD/, places to diary/YYYY/MM-DD.json; each change saves at once.
 *  `page` is the positioned box the photos sit in, inside the scrolling article. */
export function usePhotos(o: { remote: Remote; gh: Repo; md: string; page: RefObject<HTMLDivElement>; explain: (e: string) => string }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const latest = useRef(photos);
  latest.current = photos;
  const sha = useRef<string | undefined>(undefined);
  const uploading = useRef(new Set<string>()); // not in the saved places until their file is in the repo
  const busy = useRef(0);
  const failed = useRef<string | null>(null); // stays on screen until the next change, so a later save can't hide it
  const chain = useRef<Promise<void>>(Promise.resolve());
  const drag = useRef<{ file: string; from: Photo; x: number; y: number; resize: boolean; moved: boolean } | null>(null);
  const lp = layoutPath(o.md);
  const at = (file: string) => ({ ...o.gh, path: photoPath(o.md, file) });

  useEffect(() => {
    void (async () => {
      try {
        const f = await o.remote.get(lp);
        sha.current = f?.sha;
        const ps = parseLayout(f?.text);
        setPhotos(ps);
        // ponytail: every photo fetched each time a day opens; keep them in memory across days if it gets slow.
        await Promise.all(ps.map(async (p) => {
          const b64 = await invoke<string | null>("gh_get_photo", at(p.file));
          if (b64) setUrls((u) => ({ ...u, [p.file]: jpeg(b64) }));
        }));
      } catch (e) {
        setStatus(tr.diaryPhotoFailed(o.explain(String(e))));
      }
    })();
  }, []);

  // One repo change at a time, in order; the window's close waits for `pending`.
  const queue = (f: () => Promise<void>) => {
    busy.current++;
    return (chain.current = chain.current.then(f).then(
      () => setStatus(busy.current > 1 ? tr.diaryPhotoSaving : failed.current ?? tr.diarySaved),
      (e) => setStatus((failed.current = tr.diaryPhotoFailed(o.explain(String(e))))),
    ).finally(() => busy.current--));
  };
  // Saves whatever the places are when its turn comes. ponytail: on a conflict (another PC moved photos) the last
  // save wins; merge by file if two PCs edit the same day's photos.
  const saveLayout = () => queue(async () => {
    const kept = latest.current.filter((p) => !uploading.current.has(p.file));
    // No photos left: drop the places file too, or a day with no text stays in the list as an empty page.
    if (!kept.length && !uploading.current.size) {
      await invoke("gh_delete_photo", { ...o.gh, path: lp });
      sha.current = undefined;
      return;
    }
    const text = layoutText(kept);
    let r = await o.remote.put(lp, text, sha.current);
    if (r.kind === "conflict") r = await o.remote.put(lp, text, (await o.remote.get(lp))?.sha);
    if (r.kind === "conflict") throw new Error("conflict");
    sha.current = r.sha;
  });

  /** At the point (clientX, clientY), or in the middle of what the article shows. */
  const add = async (files: File[], clientX?: number, clientY?: number) => {
    const page = o.page.current;
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!page) return;
    // HEIC has no type on a PC without the HEIF extension, so it lands here: say so rather than do nothing.
    if (!images.length) return void (files.length && setStatus(tr.diaryPhotoBad));
    failed.current = null;
    const box = page.getBoundingClientRect();
    const view = page.parentElement!.getBoundingClientRect();
    const pageW = box.width;
    for (const [i, file] of images.entries()) {
      let shot: { url: string; ratio: number };
      try {
        shot = await shrink(file);
      } catch {
        setStatus(tr.diaryPhotoBad);
        continue;
      }
      const name = `${crypto.randomUUID().replace(/-/g, "")}.jpg`;
      const w = Math.min(0.4, 360 / pageW);
      const cx = (clientX ?? view.left + view.width / 2) - box.left + i * 24;
      const cy = (clientY ?? view.top + view.height / 2) - box.top + i * 24;
      const p = placePhoto({ file: name, x: 0, y: 0, w }, cx - (w * pageW) / 2, cy - (w * pageW * shot.ratio) / 2, pageW);
      uploading.current.add(name);
      setUrls((u) => ({ ...u, [name]: shot.url }));
      setPhotos((ps) => [...ps, p]);
      setStatus(tr.diaryPhotoSaving);
      void queue(async () => {
        try {
          await invoke("gh_put_photo", { ...at(name), data: shot.url.slice(shot.url.indexOf(",") + 1) });
        } catch (e) {
          latest.current = latest.current.filter((q) => q.file !== name); // the places saved next must not list it
          setPhotos(latest.current);
          throw e;
        } finally {
          uploading.current.delete(name);
        }
      });
      void saveLayout();
    }
  };

  const remove = (file: string) => {
    setAsking(null);
    setPicked(null);
    failed.current = null;
    latest.current = latest.current.filter((p) => p.file !== file);
    setPhotos(latest.current);
    // Places first: if deleting the file then fails, the page is still right and the message says so.
    void saveLayout();
    void queue(() => invoke("gh_delete_photo", at(file)));
  };

  // A press anywhere else drops the selection.
  useEffect(() => {
    const off = (ev: PointerEvent) => (ev.target as Element).closest(".photo") || setPicked(null);
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, []);

  const down = (p: Photo, resize: boolean) => (ev: PointerEvent) => {
    if (ev.button !== 0) return;
    ev.stopPropagation();
    ev.preventDefault();
    setPicked(p.file);
    (ev.currentTarget as Element).setPointerCapture(ev.pointerId);
    drag.current = { file: p.file, from: p, x: ev.clientX, y: ev.clientY, resize, moved: false };
  };
  const move = (ev: PointerEvent) => {
    const d = drag.current;
    const pageW = o.page.current?.clientWidth;
    if (!d || !pageW) return;
    const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
    d.moved ||= Math.abs(dx) + Math.abs(dy) > 2;
    const next = d.resize ? sizePhoto(d.from, dx, pageW) : placePhoto(d.from, dx, dy, pageW);
    setPhotos((ps) => ps.map((q) => (q.file === d.file ? next : q)));
  };
  const up = () => {
    if (drag.current?.moved) (failed.current = null), void saveLayout();
    drag.current = null;
  };

  const layer = (
    <>
      {photos.map((p, i) => (
        <figure key={p.file} class="photo" data-picked={picked === p.file || undefined} tabIndex={0}
          role="group" aria-label={tr.diaryPhotoLabel(i + 1)}
          style={{ left: `${p.x * 100}%`, top: `${p.y}px`, width: `${p.w * 100}%` }}
          onPointerDown={down(p, false)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onFocus={() => setPicked(p.file)}
          onKeyDown={(ev) => {
            if (ev.key === "Delete" || ev.key === "Backspace") setAsking(p.file);
            if (ev.key === "Escape") (ev.currentTarget as HTMLElement).blur();
          }}>
          {urls[p.file] ? <img src={urls[p.file]} alt="" draggable={false} /> : <div class="photo-wait" />}
          {picked === p.file && (
            <>
              <button type="button" class="icon photo-x" aria-label={tr.diaryPhotoDelete}
                onPointerDown={(ev) => ev.stopPropagation()} onClick={() => setAsking(p.file)}><Close /></button>
              <span class="photo-size" aria-hidden="true" title={tr.diaryPhotoResize}
                onPointerDown={down(p, true)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
            </>
          )}
        </figure>
      ))}
      {asking && (
        <Modal title={tr.diaryPhotoDelete} onClose={() => setAsking(null)}>
          <p class="note">{tr.diaryPhotoDeleteAsk}</p>
          <div class="actions">
            <button type="button" autoFocus onClick={() => setAsking(null)}>{tr.cancel}</button>
            <button type="button" class="primary" onClick={() => remove(asking)}>{tr.diaryPhotoDelete}</button>
          </div>
        </Modal>
      )}
    </>
  );
  return { add, layer, status, busy, chain };
}
