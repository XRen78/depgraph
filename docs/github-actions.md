# Check for circular imports in GitHub Actions

Copy the workflow below to `.github/workflows/dependency-cycles.yml` in
the **project you want to scan**. Change `./src` to the root of your source
tree. This example installs depgraph from a pinned GitHub commit: the
unscoped package of the same name on npm is **not** this project.

```yaml
name: Dependency cycles

on:
  pull_request:

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
        with:
          persist-credentials: false
      - uses: actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38 # v6
        with:
          node-version: '24'
          package-manager-cache: false
      - name: Check for circular imports
        run: >-
          npm exec --yes --ignore-scripts
          --package=https://codeload.github.com/XRen78/depgraph/tar.gz/1cd9d5e28810e033b48156e6475eeeb0db5e5230
          -- depgraph ./src --fail-on-cycles
```

The check prints the detected cycles and exits with status 1 when it finds
one. Status 2 means invalid options or an analysis/output error. The workflow does not install your project's dependencies. It scans
relative imports statically, so it is not a substitute for the TypeScript
compiler and does not resolve custom aliases. Start by scanning a directory
with few existing cycles or run the command locally without
`--fail-on-cycles` to review the current graph before enabling the check.

To update the scanner, replace the hash in the archive URL with a newer
commit you have reviewed.
