# Architecture

The current implementation is a scaffold. These flows describe the intended
design, not features that have already been implemented.

## Position coaching and bike fit

Camera capture -> pose keypoints -> joint angles -> fit rules -> voice cues.

An app captures frames and extracts keypoints. The portable core will calculate
angles in geometry, evaluate fit rules in fit, and produce cue content in
coaching. This also forms the basis for markerless bike-fit analysis.

## Virtual wind tunnel

Rider position -> frontal area/CdA -> power/speed model -> setup optimizer.

The aero module (`core/src/aero`) estimates drag area (CdA) from rider position
(`estimateCdA`: height, mass, torso angle, elbow width, head position) and
models steady-state power and speed (`powerForSpeed`, `speedForPower`) with air
density from temperature, altitude or pressure and humidity, wind speed and
direction, rolling resistance, gradient and drivetrain loss. Assumptions and
sources are documented in the module comments. These are modeled estimates
rather than direct wind-tunnel measurements.

## JSON API contract

The `core/src/index.ts` entry exports `computeAngles`, `analyzeFit`,
`generateCoachingCue`, and `simulateAero`. `simulateAero` is the exception to
the placeholder contract below: it takes `{"operation": "estimateCdA",
"position": {...}}`, `{"operation": "powerForSpeed", "speedMs": n, "ride":
{...}}` or `{"operation": "speedForPower", "powerW": n, "ride": {...}}` and
returns the matching result (`cda`, `powerW`, or `speedMs` and `speedKph`);
see `core/src/aero/index.ts` for types. The other three take a JSON string containing
an object with `values`, an array of finite numbers, and returns a JSON string
containing `status: "placeholder"` and the same `values`. Invalid input throws
an error. These placeholder responses do not represent real analysis. Inputs
and outputs must remain JSON-serializable; the core does not use browser or
Node APIs. Future contract changes must keep the TypeScript and Swift types in
sync and should be versioned when compatibility cannot be preserved.

## JavaScript in Swift

esbuild produces a self-contained ES2019 IIFE at `dist/aerocoach-core.js`,
exposing the entry functions as global `AeroCoachCore`. On macOS, the Swift
bridge loads that file into a `JSContext`, encodes a Codable request as JSON,
calls an entry function, and decodes its JSON response. Loading, JavaScript,
and decoding errors are surfaced to the caller. The application is responsible
for supplying the bundle file URL. Apple-specific code such as Vision,
AVFoundation, SwiftUI, and speech lives in app targets rather than the core.
