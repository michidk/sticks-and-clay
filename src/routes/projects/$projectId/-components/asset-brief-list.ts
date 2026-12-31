/** Bulk add: every non-empty line is one asset. "Title: brief" sets the title when the prefix is short. */
export function parseBriefList(text: string): { line: string; title: string; prompt: string }[] {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const match = /^([^:]{1,100}):\s+(\S.*)$/.exec(line);
    return match ? { line, title: match[1].trim(), prompt: match[2] } : { line, title: "", prompt: line };
  });
}
