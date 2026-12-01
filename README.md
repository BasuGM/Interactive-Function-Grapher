# GraphLab

[![Node.js 22](https://img.shields.io/badge/Node.js-22-43853d?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-111827?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-087ea4?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js CI status](https://github.com/BasuGM/Interactive-Function-Grapher/actions/workflows/nextjs.yml/badge.svg?branch=main&event=push)](https://github.com/BasuGM/Interactive-Function-Grapher/actions/workflows/nextjs.yml?query=branch%3Amain)

GraphLab plots real-valued functions of `x` on an interactive Cartesian graph. Edit several equations side by side, then move a parameter slider to see how its curve changes.

## Quickstart

Run these commands from the project directory with Node.js 22 and npm.

```sh
npm ci
npm run dev
```

Open [GraphLab locally](http://localhost:3000). The starter workspace shows a blue quadratic and an orange line. Change the quadratic’s `a` from `0.5` to `1` with the slider or value field. The parabola narrows around the same vertex while the line stays in place. Select **Reset** under **Parameters** to restore the starting values.

## Plot an equation

Select **Add equation** for a blank row or **Templates** for an editable example. Enter a bare expression, prefix it with `y =`, or use `f(x) =`.

| Try this | What to look for |
| --- | --- |
| `y = a*x^2 + b*x + c` | Three sliders control the parabola independently of the other equations. |
| `f(x) = a*sin(pi*x/2)` | Moving `a` changes the amplitude. |
| `log(x)` | The curve appears only for positive `x`. |
| `y = 1/(x - h)` | Moving `h` shifts the gap at the vertical asymptote. |

Each equation owns its sliders. A new parameter starts at `1` with a range from `-10` to `10` and a step of `0.1`. Template parameters can have different starting values.

### Expression reference

- Use `x` as the independent variable, `pi` and `e` as constants, and names like `a` or `shift_1` as parameters. Parameter names are case-sensitive.
- Use `+`, `-`, `*`, `/`, and `^` for arithmetic and parentheses for grouping. Write `a*(x + 1)` to distinguish multiplication from a function call.
- Trigonometry uses radians. Supported functions include `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `sinh`, `cosh`, and `tanh`.
- Powers and roots include `pow`, `sqrt`, `cbrt`, and `nthRoot`. Exponentials and logarithms include `exp`, `log`, `log2`, and `log10`. Use `log(x)` for the natural logarithm or `log(x, base)` for a specific base.
- Use `abs`, `floor`, `ceil`, `round`, and `sign` for absolute value, rounding, and sign.

A syntax error appears beside the equation and temporarily hides that curve. A valid expression can still have points where its result is undefined or outside the real numbers. GraphLab leaves gaps there, such as at the pole of a rational function.

## Workspace controls

| Action | How |
| --- | --- |
| Change a curve’s appearance | Select the color swatch to change its color, or the eye to toggle visibility. |
| Set a parameter precisely | Type in the value field or focus its slider and use the arrow keys. Use the settings button beside the value to edit **Minimum**, **Maximum**, and **Step**. |
| Restore starting values | Select **Reset** under **Parameters**. The configured range and step still apply. |
| Pan and zoom | Drag the graph to pan. Pinch on a touch screen, scroll while the graph is focused, or use the zoom buttons. |
| Navigate with the keyboard | Focus the graph, then use the arrow keys to pan, `+` or `=` to zoom in, and `-` to zoom out. |
| Restore the viewport | Select **Reset view** or press `0` or `Home` with the graph focused. |

The minimum must be below the maximum. Use a positive step that fits within the range. GraphLab rounds values to increments counted from the minimum.

GraphLab saves equations, slider settings, curve colors and visibility, and the **System**, **Light**, or **Dark** preference in browser storage. Saved work belongs to the browser profile and site address. For example, the development URL and the static preview URL have separate workspaces. The viewport opens at its default position on reload.

## Build, preview, and host

Build the static site, then serve it locally with Python 3.

```sh
npm run build
python3 tests/serve-static.py
```

Open the [static preview](http://127.0.0.1:4173). To deploy, publish the contents of `out/` at the root of a static host and keep the generated `_next/` directory alongside `index.html`.

See the [developer guide](docs/DEVELOPMENT.md) for architecture, extension examples, and test commands.
