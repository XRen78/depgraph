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

const formats = new Set(["pretty", "json", "mermaid", "dot"]);
let targetDir;
let format = "pretty";
let failOnCycles = false;
let outFile;
let summaryOnly = false;

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--format" || a === "-f") {
    format = optionValue(++i, "--format", "a format");
    if (!formats.has(format)) {
      usageError(`Unknown format '${format}' (expected: pretty, json, mermaid, dot).`);
    }
  } else if (a === "--fail-on-cycles") {
    failOnCycles = true;
  } else if (a === "--summary") {
    summaryOnly = true;
  } else if (a === "--out" || a === "-o") {
    outFile = optionValue(++i, "--out", "a file path");
  } else if (!a.startsWith("-")) {
    if (targetDir !== undefined) usageError("Expected at most one directory.");
    targetDir = a;
  } else {
    usageError(`Unknown option '${a}'.`);
  }
}

targetDir ??= ".";
let analysis;
try {
  analysis = analyzeProject(targetDir);
} catch (error) {
  fail(`Cannot analyze '${targetDir}': ${error.message}`);
}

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
} else {
  output = formatPretty(analysis);
}

if (outFile !== undefined) {
  try {
    fs.writeFileSync(outFile, output, "utf8");
  } catch (error) {
    fail(`Cannot write '${outFile}': ${error.message}`);
  }
  console.log(`Wrote ${summaryOnly ? "summary" : format} output to ${outFile}`);
} else {
  process.stdout.write(output);
}

if (failOnCycles && analysis.cycles.length > 0) {
  process.exitCode = 1;
}

function optionValue(index, option, what) {
  const value = args[index];
  if (!value || value.startsWith("-")) usageError(`${option} requires ${what}.`);
  return value;
}

function usageError(message) {
  fail(`${message} Run 'depgraph --help'.`);
}

function fail(message) {
  console.error(`depgraph: ${message}`);
  process.exit(2);
}

function printHelp() {
  console.log(`depgraph — Zero-dependency JS/TS dependency graph & circular import analyzer.

USAGE:
  depgraph [DIR] [OPTIONS]

OPTIONS:
  -f, --format <FMT>   Output format: pretty (default), json, mermaid, dot
  -o, --out <FILE>     Write output to a file instead of stdout
      --fail-on-cycles Exit with code 1 if circular dependencies are detected
      --summary         Print counts on one line
  -h, --help           Show help
  -V, --version        Show version`);
}
