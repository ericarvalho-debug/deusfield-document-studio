import { test } from "node:test";
import assert from "node:assert/strict";
import { isAllowedOrigin } from "../cors-policy.js";

test("allows the published Lovable preview origin for dashboard API calls", () => {
  assert.equal(isAllowedOrigin("https://deusfield-document-studio.lovable.app"), true);
  assert.equal(isAllowedOrigin("https://preview--deusfield-document-studio.lovable.app"), true);
});

test("allows configured origins and rejects unrelated sites", () => {
  assert.equal(isAllowedOrigin("https://panel.example.com", "https://panel.example.com"), true);
  assert.equal(isAllowedOrigin("https://unrelated.example.com", "https://panel.example.com"), false);
});

test("allows non-browser requests without an Origin header", () => {
  assert.equal(isAllowedOrigin(undefined), true);
});
