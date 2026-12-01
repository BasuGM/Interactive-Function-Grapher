# Developing GraphLab

Start with the [README](../README.md) for setup and usage. GraphLab is a Next.js App Router application that exports a static page. Equation editing, rendering, and persistence run in the browser.

## From equation to curve

1. [The equation editor](../components/equation-panel.tsx) sends source text to the [workspace store](../lib/workspace.ts). Editing the blue quadratic, for example, updates that equation by its stable ID.
2. [The expression engine](../lib/expression.ts) strips the optional `y =` or `f(x) =` prefix and parses the right-hand side with math.js. It validates the AST using an allowlist of node types, operators, function names, and argument counts. It collects parameter names in order of first appearance, which gives the starter quadratic its `a`, `b`, and `c` sliders. It then compiles the expression and extracts TeX for the KaTeX preview. The cache is keyed by the trimmed right-hand side.
3. The Zustand store reconciles slider settings by equation ID and parameter name. An invalid or empty draft keeps its previous settings. A valid edit preserves settings for retained names, initializes new names, and drops names absent from the new expression. [The slider module](../lib/sliders.ts) uses Zod to validate bounds and step and snaps values to increments counted from the minimum.
4. [The graph panel](../components/graph-panel.tsx) batches workspace changes on animation frames. Each curve binds the current slider values into a numeric `Map` and varies `x` during sampling. Slider updates change the scope while reusing the compiled expression. The graph’s local viewport controls scale and translation, and Mafs supplies the Cartesian grid and SVG coordinate transform.
5. [The sampler](../lib/plot.ts) starts with coarse horizontal intervals. It checks the midpoint against a straight line between the endpoints and subdivides where more detail is needed. It clips segments to the viewport and starts a new SVG subpath across undefined or unresolved intervals. Sampling depth and evaluation count are bounded. Very narrow gaps or rapid oscillations can fall between sample points at a given zoom level.

## Browser storage

Zustand stores a versioned `{ version, state }` record under `graphlab-workspace` in localStorage. The current version is `1`.

| Stored field | Contents |
| --- | --- |
| `state.theme` | `system`, `light`, or `dark` |
| `state.equations` | Ordered records containing `id`, `source`, palette index `color`, `visible`, and a `sliders` map keyed by parameter name |
| Each slider entry | `min`, `max`, `step`, current `value`, and reset target `initial` |

After mount, the store validates the saved payload with Zod and reconciles its parameters against the saved equation text. Missing, malformed, or unsupported-version data starts from the built-in workspace. A valid empty equation list stays empty. If storage is unavailable, the workspace can still operate in memory.

Compiled expressions, previews, sampled paths, and viewport state are derived during the session. When changing the persisted shape, review the Zod schema, Zustand version, and [workspace tests](../tests/workspace.test.ts) together.

## Add a template or function

### Add a template

Add an entry to [the template list](../lib/equations.ts). Give it a menu name, source, and parameter starting values keyed by name. Append entries to keep the existing quadratic at the index the starter workspace uses. This entry adds a damped sine curve with two sliders.

```ts
{
  name: "Damped sine",
  source: "y = a*exp(-b*x)*sin(x)",
  values: { a: 2, b: 0.2 },
}
```

Verify that the template opens as an editable equation with its intended sliders. Extend [the equation panel tests](../tests/equation-panel.test.tsx) if the change introduces new behavior or changes an existing preset.

### Add a scalar function

Confirm that `mathjs/number` provides the function and the intended signature. Add its name and allowed argument counts to [the expression engine](../lib/expression.ts). In [the expression tests](../tests/expression.test.ts), cover a known numeric result, rejected argument counts, and undefined samples if the function has a restricted domain. Add a [sampler regression test](../tests/plot.test.ts) if the change requires new plotting behavior.

## Checks

Run type checking and the Vitest suite from the project directory.

```sh
npm run typecheck
npm test
```

Vitest covers expression parsing and evaluation, slider and storage behavior, and curve sampling. React Testing Library covers the equation editor and its controls.

For [Playwright](../playwright.config.ts), install Chromium once, build the export, and run the tests. Python 3 must be available for the static server.

```sh
npx playwright install chromium
npm run build
npm run test:e2e
```

Playwright serves `out/` at `http://127.0.0.1:4173` and runs desktop Chromium and mobile Chromium emulation. To narrow a run, pass `--project desktop` or `--project mobile` after `npm run test:e2e --`. The layout checks save light and dark screenshots in `test-results/`. Playwright also keeps traces there for failed tests.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `npm ci` reports a React peer warning | Mafs uses a resize observer whose declared peer range ends at React 18. The lockfile installs with npm and GraphLab is tested with React 19. |
| The preview reports a missing static export | Run `npm run build` and check for `out/index.html`. |
| Port `4173` is occupied | Check the listener and free the port if it serves another app. Outside CI, Playwright can reuse a running GraphLab static preview. |
| A different workspace appears in the preview | Check the address and browser profile. Local storage uses separate records for different origins, including different ports. |

The development and production scripts explicitly use Webpack. This avoids the worker-port restriction that blocked Turbopack in the original development environment.
