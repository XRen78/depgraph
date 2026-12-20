# depgraph

[![Release](https://img.shields.io/github/v/release/XRen78/depgraph?style=flat-square&color=58a6ff)](https://github.com/XRen78/depgraph/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-green?style=flat-square)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B%20zero--deps-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)

**Zero-dependency JS/TS static dependency graph analyzer** — detect circular imports, find orphan files, compute module coupling metrics, and export **Mermaid** or **Graphviz DOT** architecture diagrams.

```text
$ depgraph ./src
Analyzed 24 file(s), 41 internal dependency edge(s).

Circular dependencies (1):
  ! auth/session.ts -> auth/token.ts -> auth/session.ts

Entrypoints (2): index.ts, cli.ts
Isolated/orphan files (1): legacy/old-helper.ts

Most imported modules:
   11x  utils/logger.ts  (imports 0)
    7x  config/env.ts    (imports 1)
```

## Quickstart

```bash
# Install directly from GitHub
npm install -g github:XRen78/depgraph

# Analyze a JS/TS codebase
depgraph ./src

# Fail CI if any circular import exists
depgraph ./src --fail-on-cycles

# Export a Mermaid diagram ready for GitHub READMEs
depgraph ./src --format mermaid --out graph.mmd
```

See the [GitHub Actions example](docs/github-actions.md) to run the cycle check
in pull requests without installing project dependencies. The CLI exits with
status 1 for a detected cycle (with `--fail-on-cycles`) and 2 for invalid
arguments or an analysis/output error.

## TypeScript module files

The analyzer scans `.mts` and `.cts` files. Relative imports ending in
`.mjs` or `.cjs` link to the matching `.mts` or `.cts` source when the exact
runtime file is absent. This is a static graph heuristic, not a full
TypeScript module resolver. It includes type-only imports in the source graph.
Import-like text in strings or comments can confuse the heuristic; a cycle
report is not an exhaustive listing of all overlapping cycle paths.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

MIT — see [LICENSE](./LICENSE).
