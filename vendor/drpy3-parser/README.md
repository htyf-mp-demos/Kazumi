# drpy3 Worker HTML parser

This parser is used only in the JavaScript rules Worker. `htmlParser.js` and
`jsonpathplus.min.js` come from hjdhnx/drpy3 commit
`e5b89fd779de2a7552feec74d5bd020962ccd2f2`, under the licenses in
`LICENSES.txt`. The original hashes are recorded in the Worker probe README.
The sole change to `htmlParser.js` imports the bundled JSONPath namespace so
that the browser bundle can use it without relying on a global variable.

`node scripts/build-drpy3-parser.cjs` builds the browser ESM with the existing
Cheerio dependency and esbuild 0.25.5. It writes the generated code and license
notices to `src/collector/script/drpy3-parser.json`, which is included in the
application bundle. Run the generator again after changing parser inputs or
their dependencies, update the notices if the dependency tree changes, and
rerun the Worker and rule tests. The source hashes checked by the generator
prevent accidentally packaging different upstream files.
