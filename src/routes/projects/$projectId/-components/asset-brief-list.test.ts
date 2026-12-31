import { expect, test } from "bun:test";
import { parseBriefList } from "./asset-brief-list";
import { formatStartingPointLabel } from "./starting-point-field";

test("each non-empty line becomes one asset, with an optional Title: prefix", () => {
  expect(parseBriefList("Snow boulder: a 1 m rounded prop\n\n  a wooden crate \nhttps://x.y/z")).toEqual([
    { line: "Snow boulder: a 1 m rounded prop", title: "Snow boulder", prompt: "a 1 m rounded prop" },
    { line: "a wooden crate", title: "", prompt: "a wooden crate" },
    { line: "https://x.y/z", title: "", prompt: "https://x.y/z" },
  ]);
});

test("saved-version labels drop ISO time and round 0", () => {
  const iso = "2026-10-18T07:12:40.448Z";
  const when = new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  expect(formatStartingPointLabel(`Magic Scroll · ${iso} · round 0`)).toBe(`Magic Scroll · ${when}`);
  expect(formatStartingPointLabel(`A · B · ${iso} · round 2`)).toBe(`A · B · ${when} · Review round 2`);
  expect(formatStartingPointLabel("Plain label")).toBe("Plain label");
});
