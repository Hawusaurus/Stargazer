// The stargazing diary: what was seen and when. Lives on this device only; a copy can be saved to a file and loaded again.
(function (SG) {
  'use strict';
  const MAX = 5000, LONG = 1000;
  const text = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, n) : '');
  /** Turns anything into a proper entry, or nothing. Files can come from anywhere, so nothing in them is taken on trust. */
  const clean = (e) => {
    if (!e || typeof e !== 'object') return null;
    const at = Number(e.at), id = text(e.id, 60), name = text(e.name, 80), u = text(e.u, 60);
    if (!name || !id || !u || !(at > Date.UTC(2000, 0, 1) && at < Date.UTC(2100, 0, 1))) return null;
    return { u, id, name, at, place: text(e.place, 80), note: text(e.note, LONG) };
  };

  SG.Diary = class {
    /** "read" gives the saved text, "write" saves it and says whether that worked. */
    constructor(read, write) {
      this.write = write; this.seen = [];
      let saved = null; try { saved = JSON.parse(read()); } catch { /* nothing there yet */ }
      this.seen = this.sort((Array.isArray(saved?.seen) ? saved.seen : []).map(clean).filter(Boolean));
    }
    sort(list) { return list.sort((a, b) => b.at - a.at); }
    save() { return this.write(this.file()); }
    file() { return JSON.stringify({ app: 'stargazer', version: 1, seen: this.seen }, null, 1); }
    of(id) { return this.seen.filter((e) => e.id === id); }
    /** How many different things there are in it. */
    get things() { return new Set(this.seen.map((e) => e.id)).size; }
    /** Adds something seen just now. A second tap the same evening gives back the entry that is already there. */
    add({ id, name, at = Date.now(), place = '' }) {
      const again = this.of(id).find((e) => Math.abs(e.at - at) < 6 * 3600e3);
      if (again) return { entry: again, first: false, again: true, saved: true };
      const first = !this.of(id).length, entry = clean({ u: `${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, id, name, at, place, note: '' });
      this.seen.push(entry); this.sort(this.seen);
      return { entry, first, again: false, saved: this.save() };
    }
    change(u, what) {
      const i = this.seen.findIndex((e) => e.u === u), next = i < 0 ? null : clean({ ...this.seen[i], ...what });
      if (!next) return false;
      this.seen[i] = next; this.sort(this.seen);
      return this.save();
    }
    /** Takes an entry out and hands it back, so it can be put in again. */
    remove(u) { const i = this.seen.findIndex((e) => e.u === u); if (i < 0) return null; const [e] = this.seen.splice(i, 1); this.save(); return e; }
    putBack(e) { if (this.seen.some((x) => x.u === e.u)) return; this.seen.push(e); this.sort(this.seen); this.save(); }
    /** Adds what is in a saved copy to what is already here. Nothing gets lost: the longer note wins. */
    load(file) {
      let d; try { d = JSON.parse(file); } catch { return { ok: false }; }
      if (d?.app !== 'stargazer' || !Array.isArray(d.seen)) return { ok: false };
      let added = 0, same = 0;
      for (const e of d.seen.slice(0, MAX).map(clean).filter(Boolean)) {
        const here = this.seen.find((x) => x.u === e.u);
        if (here) { same++; if (e.note.length > here.note.length) here.note = e.note; } else if (this.seen.length < MAX) { this.seen.push(e); added++; }
      }
      this.sort(this.seen);
      return { ok: true, added, same, saved: this.save() };
    }
  };
})(window.SG = window.SG || {});
