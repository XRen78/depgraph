#!/usr/bin/env node
import fs from "node:fs";
import { analyzeProject, formatDot, formatMermaid, formatPretty } from "../src/index.js";

const args = process.argv.slice(2);

if (args.includes("-h") || args.includes("--help")) {
  printHelp();
  process.exit(0);
}

if (args.includes("-V") || args.includes("--version")) {
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  console.log(`depgraph ${pkg.version}`);
  process.exit(0);
}

let targetDir = ".";
let format = "pretty";
let failOnCycles = false;
let outFile = null;
let summaryOnly = false;

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--format" || a === "-f") {
    format = args[++i] || "pretty";
  } else if (a === "--fail-on-cycles") {
    failOnCycles = true;
  } else if (a === "--summary") {
    summaryOnly = true;
  } else if (a === "--out" || a === "-o") {
    outFile = args[++i];
  } else if (!a.startsWith("-")) {
    targetDir = a;
  } else {
    console.error(`Unknown option '${a}'. Run 'depgraph --help'.`);
    process.exit(2);
  }
}

const analysis = analyzeProject(targetDir);

let output;
if (summaryOnly) {
  output =
    `files=${analysis.fileCount} edges=${analysis.edgeCount} cycles=${analysis.cycles.length} orphans=${analysis.orphans.length} entrypoints=${analysis.entrypoints.length}\n`;
} else if (format === "json") {
  output = JSON.stringify(analysis, null, 2) + "\n";
} else if (format === "mermaid") {
  output = formatMermaid(analysis);
} else if (format === "dot") {
  output = formatDot(analysis);
} else if (format === "pretty") {
  output = formatPretty(analysis);
} else {
  console.error(`Unknown format '${format}' (expected: pretty, json, mermaid, dot)`);
  process.exit(2);
}

if (outFile) {
  fs.writeFileSync(outFile, output, "utf8");
  console.log(`Wrote ${format} output to ${outFile}`);
} else {
  process.stdout.write(output);
}

if (failOnCycles && analysis.cycles.length > 0) {
  process.exit(1);
}

function printHelp() {
  console.log(`depgraph — Zero-dependency JS/TS dependency graph & circular import analyzer.

USAGE:
  depgraph [DIR] [OPTIONS]

OPTIONS:
  -f, --format <FMT>   Output format: pretty (default), json, mermaid, dot
  -o, --out <FILE>     Write output to a file instead of stdout
      --fail-on-cycles Exit with code 1 if circular dependencies are detected
  -h, --help           Show help
  -V, --version        Show version`);
}
