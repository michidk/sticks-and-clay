import { sql } from "../src/db/client";
import { pruneStorage } from "../src/lib/storage-gc.server";

// Usage: bun scripts/prune-storage.ts [--apply]. Without --apply it only reports what it would remove.
console.log(JSON.stringify(await pruneStorage({ apply: process.argv.includes("--apply") }), null, 2));
await sql.end();
