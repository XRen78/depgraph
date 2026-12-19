# depgraph

**Zero-dependency JS/TS static dependency graph analyzer** — detect circular imports, find orphan files, compute module coupling metrics, and export **Mermaid** or **Graphviz DOT** architecture diagrams.

## Features

- **Zero npm dependencies** — pure Node.js (18+).
- **Circular dependency detection** — finds exact import cycles (`a.js -> b.js -> a.js`) with `--fail-on-cycles` for CI gates.
- **Orphan & entrypoint detection** — spots dead/unused modules and root entrypoints.
- **Diagram export** — generates ready-to-paste **Mermaid** (`--format mermaid`) and **Graphviz DOT** (`--format dot`) graphs.

## Quickstart

```bash
# Analyze current project
node bin/depgraph.js ./src

# Fail CI if any circular import exists
node bin/depgraph.js ./src --fail-on-cycles

# Export a Mermaid diagram for your README
node bin/depgraph.js ./src --format mermaid --out graph.mmd

# Export JSON metrics
node bin/depgraph.js ./src --format json
```

## Programmatic API

```js
import { analyzeProject, formatMermaid } from "depgraph";

const report = analyzeProject("./src");
console.log("Cycles:", report.cycles);
console.log("Orphans:", report.orphans);
console.log(formatMermaid(report));
```

## Running Tests

```bash
npm test
```

## License

MIT — see [LICENSE](./LICENSE).
