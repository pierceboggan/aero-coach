# AeroCoach

AeroCoach aims to use an iPhone or Mac camera to coach a rider's position by
voice, provide markerless bike-fit analysis, and explore aerodynamic setup
changes in a virtual wind tunnel. The current implementation is a scaffold,
not a working coaching or simulation system.

## Components

- `core/`: portable TypeScript engine with a geometry module (skeleton model, joint angles,
  smoothing), a fit module (pedal-cycle detection and Retul-style report) and placeholder
  coaching and aero modules and a JSON-in/JSON-out API.
- `web/`: a minimal Vite page that renders the fit report from recorded keypoint JSON.
- `swift/`: a Swift package that loads the JavaScript bundle in JavaScriptCore
  and exposes Codable request and response types.

Apple-specific camera, Vision, speech, and UI code belongs in app targets.
See [the architecture](docs/ARCHITECTURE.md) for the intended data flows and
bridge contract.

## Development

Install Node.js 22.13 or later, then:

```sh
cd core
npm ci
npm run lint
npm test
npm run build
npm run test:bundle
npm run web:dev
```

The build produces `dist/aerocoach-core.js` at the repository root. To run the
Swift bridge tests on macOS with Swift 6 or later, build the bundle first, then:

```sh
cd swift
swift test
```
