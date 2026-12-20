import fs from "node:fs";
import path from "node:path";

const DEFAULT_EXTENSIONS = [".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".mts", ".cts"];
const DEFAULT_IGNORE = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "coverage",
  ".next",
  ".nuxt",
  "target",
]);

/**
 * Strip single-line and multi-line comments so commented-out imports aren't counted.
 */
function stripComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

/**
 * Extract relative import/export/require specifiers from JS/TS source code.
 */
export function extractSpecifiers(source) {
  const cleaned = stripComments(source);
  const specifiers = new Set();

  const patterns = [
    /(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g,
    /import\s*\(\s*["']([^"']+)["']\s*\)/g,
    /require\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];

  for (const re of patterns) {
    let m;
    while ((m = re.exec(cleaned)) !== null) {
      const spec = m[1];
      if (spec.startsWith(".")) {
        specifiers.add(spec);
      }
    }
  }
  return [...specifiers];
}

function walkFiles(dir, extensions, ignoreSet, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoreSet.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, extensions, ignoreSet, out);
    } else if (entry.isFile() && extensions.includes(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

function resolveImport(fromFile, spec, extensions) {
  const base = path.resolve(path.dirname(fromFile), spec);

  // 1. Exact file match
  if (fs.existsSync(base) && fs.statSync(base).isFile()) {
    return base;
  }

  // 2. Match TypeScript source extensions to explicit JS runtime imports.
  // Keep exact-file precedence above; do not conflate ESM and CommonJS.
  const runtimeExt = path.extname(base);
  const tsExtensions = {
    ".js": [".ts", ".tsx"],
    ".mjs": [".mts"],
    ".cjs": [".cts"],
  }[runtimeExt];
  if (tsExtensions) {
    const stem = base.slice(0, -runtimeExt.length);
    for (const ext of tsExtensions) {
      if (!extensions.includes(ext)) continue;
      const candidate = stem + ext;
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  } else {
    for (const ext of extensions) {
      const candidate = base + ext;
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }

  // 3. Directory index file
  if (fs.existsSync(base) && fs.statSync(base).isDirectory()) {
    for (const ext of extensions) {
      const idx = path.join(base, `index${ext}`);
      if (fs.existsSync(idx) && fs.statSync(idx).isFile()) {
        return idx;
      }
    }
  }

  return null;
}

function toRel(rootDir, filePath) {
  return path.relative(rootDir, filePath).split(path.sep).join("/");
}

/**
 * Report cycles discovered through DFS back edges, without enumerating every
 * simple cycle. A directed cycle is present if this returns any results.
 */
export function findCycles(graph) {
  const visited = new Set();
  const inStack = new Set();
  const stack = [];
  const seenKeys = new Set();
  const cycles = [];

  function dfs(node) {
    visited.add(node);
    inStack.add(node);
    stack.push(node);

    for (const dep of graph[node] || []) {
      if (!visited.has(dep)) {
        dfs(dep);
      } else if (inStack.has(dep)) {
        const start = stack.indexOf(dep);
        const cycle = [...stack.slice(start), dep];
        const canonical = [...cycle.slice(0, -1)].sort().join("|");
        if (!seenKeys.has(canonical)) {
          seenKeys.add(canonical);
          cycles.push(cycle);
        }
      }
    }

    stack.pop();
    inStack.delete(node);
  }

  for (const node of Object.keys(graph).sort()) {
    if (!visited.has(node)) {
      dfs(node);
    }
  }

  return cycles;
}

/**
 * Analyze a JS/TS project directory and return graph, cycles, orphans, and coupling metrics.
 */
export function analyzeProject(rootDir, options = {}) {
  const absRoot = path.resolve(rootDir);
  const extensions = options.extensions || DEFAULT_EXTENSIONS;
  const ignoreSet = new Set([...DEFAULT_IGNORE, ...(options.ignore || [])]);

  const files = walkFiles(absRoot, extensions, ignoreSet).sort();
  const graph = {};
  const fanIn = {};
  const unresolved = [];

  for (const f of files) {
    const rel = toRel(absRoot, f);
    graph[rel] = [];
    fanIn[rel] = 0;
  }

  for (const f of files) {
    const rel = toRel(absRoot, f);
    const src = fs.readFileSync(f, "utf8");
    const specs = extractSpecifiers(src);

    for (const spec of specs) {
      const target = resolveImport(f, spec, extensions);
      if (!target) {
        unresolved.push({ from: rel, specifier: spec });
        continue;
      }
      const targetRel = toRel(absRoot, target);
      if (graph[targetRel] !== undefined) {
        if (!graph[rel].includes(targetRel)) {
          graph[rel].push(targetRel);
          fanIn[targetRel] = (fanIn[targetRel] || 0) + 1;
        }
      }
    }
  }

  const cycles = findCycles(graph);
  const orphans = Object.keys(graph).filter((f) => fanIn[f] === 0 && graph[f].length === 0);
  const entrypoints = Object.keys(graph).filter((f) => fanIn[f] === 0 && graph[f].length > 0);

  const topImported = Object.entries(fanIn)
    .map(([file, count]) => ({ file, importedBy: count, imports: graph[file].length }))
    .sort((a, b) => b.importedBy - a.importedBy || a.file.localeCompare(b.file))
    .slice(0, 10);

  return {
    root: absRoot,
    fileCount: files.length,
    edgeCount: Object.values(graph).reduce((sum, deps) => sum + deps.length, 0),
    graph,
    cycles,
    orphans,
    entrypoints,
    unresolved,
    topImported,
  };
}

export function formatMermaid(analysis) {
  const ids = new Map();
  const nodes = Object.keys(analysis.graph).sort();
  nodes.forEach((n, idx) => ids.set(n, `N${idx}`));

  const lines = ["flowchart LR"];
  for (const n of nodes) {
    lines.push(`  ${ids.get(n)}["${n}"]`);
  }
  for (const n of nodes) {
    for (const dep of analysis.graph[n]) {
      lines.push(`  ${ids.get(n)} --> ${ids.get(dep)}`);
    }
  }
  return lines.join("\n") + "\n";
}

export function formatDot(analysis) {
  const lines = ["digraph depgraph {", '  rankdir=LR;', '  node [shape=box, fontname="monospace"];'];
  for (const [file, deps] of Object.entries(analysis.graph)) {
    if (deps.length === 0) {
      lines.push(`  "${file}";`);
    } else {
      for (const dep of deps) {
        lines.push(`  "${file}" -> "${dep}";`);
      }
    }
  }
  lines.push("}");
  return lines.join("\n") + "\n";
}

export function formatPretty(analysis) {
  const lines = [];
  lines.push(`Analyzed ${analysis.fileCount} file(s), ${analysis.edgeCount} internal dependency edge(s).`);
  lines.push("");

  if (analysis.cycles.length === 0) {
    lines.push("Circular dependencies: none");
  } else {
    lines.push(`Circular dependencies (${analysis.cycles.length}):`);
    for (const c of analysis.cycles) {
      lines.push(`  ! ${c.join(" -> ")}`);
    }
  }

  lines.push("");
  lines.push(`Entrypoints (${analysis.entrypoints.length}): ${analysis.entrypoints.join(", ") || "none"}`);
  lines.push(`Isolated/orphan files (${analysis.orphans.length}): ${analysis.orphans.join(", ") || "none"}`);

  if (analysis.topImported.length > 0) {
    lines.push("");
    lines.push("Most imported modules:");
    for (const item of analysis.topImported.filter((i) => i.importedBy > 0).slice(0, 8)) {
      lines.push(`  ${String(item.importedBy).padStart(3)}x  ${item.file}  (imports ${item.imports})`);
    }
  }

  return lines.join("\n") + "\n";
}
