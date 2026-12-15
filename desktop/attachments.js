import path from "node:path";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { attachments, resolveFile } from "../src/files.js";

// The OS picker and a drop are grants for individual files. Keep snapshots
// in memory until Send so a later replacement can't change what gets shared.
export class Selections {
  #files = new Map();
  #reading;
  clear() {
    this.#reading?.abort();
    this.#files.clear();
  }
  remove(id) {
    this.#files.delete(id);
  }
  read(ids) {
    return [...new Set(ids)].map((id) => {
      const entry = this.#files.get(id);
      if (!entry) throw Error("Select the attachment again.");
      const { name, extra, images } = entry;
      return { name, extra, images };
    });
  }
  async add(paths) {
    if (this.#reading) throw Error("Wait for the previous files to finish.");
    if (paths.length > 20) throw Error("Choose up to 20 files at once.");
    const controller = (this.#reading = new AbortController());
    const errors = [];
    try {
      for (const file of new Set(paths)) {
        if (!file || !path.isAbsolute(file)) {
          errors.push("Drop local files from your computer.");
          continue;
        }
        const name = path.basename(file);
        try {
          const parent = fs.realpathSync(path.dirname(file));
          const source = path.join(parent, name);
          const volume = path.parse(source).root;
          resolveFile(volume, path.relative(volume, source));
          if (!fs.lstatSync(source).isFile())
            throw Error("Choose individual files.");
          const rows = [...this.#files.values()];
          if (rows.some((row) => row.source === source)) continue;
          if (rows.length >= 20) throw Error("Attach up to 20 files.");
          const item = await attachments(parent, [name], controller.signal);
          controller.signal.throwIfAborted();
          if (
            rows.reduce((n, row) => n + row.images.length, item.images.length) >
            4
          )
            throw Error("Attach up to four images.");
          if (
            rows.reduce((n, row) => n + row.extra.length, item.extra.length) >
            60000
          )
            throw Error("Attached text exceeds 60,000 characters.");
          this.#files.set(randomUUID(), { source, name, ...item });
        } catch (e) {
          controller.signal.throwIfAborted();
          errors.push(
            name + " · " + (e.code ? "Could not open this file." : e.message),
          );
        }
      }
      return {
        items: [...this.#files].map(([id, { name }]) => ({ id, name })),
        errors,
      };
    } finally {
      this.#reading = null;
    }
  }
}
