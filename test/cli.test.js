import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/depgraph.js", import.meta.url));

test("CLI reserves status 1 for a detected cycle and rejects incomplete scans", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "depgraph-cli-"));
  function run(...args) {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: "utf8" });
    assert.ifError(result.error);
    return result;
  }
  try {
    fs.mkdirSync(path.join(dir, "cycle dir"));
    fs.writeFileSync(path.join(dir, "cycle dir", "a.js"), 'import "./a.js";');
    fs.mkdirSync(path.join(dir, "plain dir"));
    fs.writeFileSync(path.join(dir, "plain dir", "b.js"), "export {};");
    const cases = [
      { args: ["cycle dir", "--out", "--fail-on-cycles"], diagnostic: "--out requires" },
      { args: ["cycle dir", "--out"], diagnostic: "--out requires" },
      { args: ["cycle dir", "--format"], diagnostic: "--format requires" },
      { args: ["cycle dir", "--format", "bad", "--summary"], diagnostic: "Unknown format" },
      { args: ["cycle dir", "plain dir", "--fail-on-cycles"], diagnostic: "one directory" },
      { args: ["no-such-directory", "--fail-on-cycles"], diagnostic: "Cannot analyze" },
      { args: ["cycle dir", "--out", "cycle dir"], diagnostic: "Cannot write" },
    ];
    for (const { args, diagnostic } of cases) {
      const result = run(...args);
      assert.equal(result.status, 2, args.join(" "));
      assert.ok(result.stderr.includes(diagnostic), result.stderr);
      assert.ok(!result.stderr.includes("at Object."), result.stderr);
    }
    assert.ok(!fs.existsSync(path.join(dir, "--fail-on-cycles")));
    assert.equal(run("cycle dir", "--fail-on-cycles", "--out", "result.json", "-f", "json").status, 1);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "result.json"), "utf8")).cycles, [["a.js", "a.js"]]);
    assert.equal(run("plain dir", "--fail-on-cycles").status, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
