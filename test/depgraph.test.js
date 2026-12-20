import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { analyzeProject, formatMermaid, formatDot } from "../src/index.js";

test("detects circular dependencies, orphans, and renders Mermaid/DOT", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "depgraph-test-"));
  try {
    fs.writeFileSync(path.join(dir, "index.js"), `import "./a.js";\nimport "./util.js";\n`);
    fs.writeFileSync(path.join(dir, "a.js"), `import "./b.js";\nimport "./util.js";\n`);
    fs.writeFileSync(path.join(dir, "b.js"), `import "./a.js";\nimport "./util.js";\n`);
    fs.writeFileSync(path.join(dir, "util.js"), `export const x = 1;\n`);
    fs.writeFileSync(path.join(dir, "orphan.js"), `// nobody imports me\nexport const y = 2;\n`);

    const res = analyzeProject(dir);
    assert.equal(res.fileCount, 5);
    assert.equal(res.cycles.length, 1);
    assert.deepEqual(res.cycles[0], ["a.js", "b.js", "a.js"]);
    assert.deepEqual(res.orphans, ["orphan.js"]);
    assert.deepEqual(res.entrypoints, ["index.js"]);
    assert.equal(res.topImported[0].file, "util.js");
    assert.equal(res.topImported[0].importedBy, 3);

    const mmd = formatMermaid(res);
    assert.ok(mmd.startsWith("flowchart LR"));
    assert.ok(mmd.includes('["util.js"]'));

    const dot = formatDot(res);
    assert.ok(dot.includes('"a.js" -> "b.js";'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("follows NodeNext .mjs/.cjs import paths to .mts/.cts source files", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "depgraph-nodenext-"));
  try {
    const fixtures = {
      "entry.mts": 'import "./helper.mjs";\nimport "./legacy.cjs";',
      "helper.mts": 'export * from "./entry.mjs";',
      "helper.ts": "export {};",
      "legacy.cts": "export {};",
      "external.mts": 'import "./missing.cjs";',
      "missing.mts": "export {};",
    };
    for (const [file, contents] of Object.entries(fixtures)) {
      fs.writeFileSync(path.join(dir, file), contents);
    }
    const result = analyzeProject(dir);
    assert.deepEqual(result.graph["entry.mts"], ["helper.mts", "legacy.cts"]);
    assert.deepEqual(result.graph["helper.mts"], ["entry.mts"]);
    assert.deepEqual(result.cycles, [["entry.mts", "helper.mts", "entry.mts"]]);
    assert.deepEqual(result.unresolved, [{ from: "external.mts", specifier: "./missing.cjs" }]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
