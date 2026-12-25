import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWaStore } from "../wa-store.mjs";

test("o histórico do WhatsApp sobrevive a um reinício quando há volume", () => {
  const dir = mkdtempSync(join(tmpdir(), "wa-"));
  const contacts = new Map(), messages = new Map();
  const store = createWaStore(contacts, messages, { dir });
  contacts.set("a", { id: "a" });
  messages.set("a", [{ text: "oi" }]);
  store.save();
  store.flush();
  const again = new Map(), againMessages = new Map();
  createWaStore(again, againMessages, { dir });
  assert.deepEqual([...again.keys()], ["a"]);
  assert.equal(againMessages.get("a")[0].text, "oi");
  rmSync(dir, { recursive: true });
});
