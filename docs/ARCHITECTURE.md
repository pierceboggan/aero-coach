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

The aero module will estimate how position affects frontal area and drag area
(CdA), model power and speed, and explore setup changes. These are modeled
estimates rather than direct wind-tunnel measurements.

## JSON API contract

The `core/src/index.ts` entry exports `computeAngles`, `analyzeFit`,
`generateCoachingCue`, and `simulateAero`.

`computeAngles` is implemented (see `core/src/geometry`). Its request is a JSON
object with exactly one of `skeleton` (`{left?, right?}`, each a map of joint
name -> `{x, y, confidence}` using image coordinates with y down; joints are
ear, shoulder, elbow, wrist, hip, knee, ankle, heel, toe) or `frames` (an array
of `{timestamp, skeleton}` with strictly increasing timestamps in seconds,
smoothed per joint with a One-Euro filter). Optional fields: `side` (`left`,
`right`, or `auto` to pick the more confident side), `minConfidence` (default
0.3; lower-confidence joints are ignored) and `smoothing`
(`minCutoff`, `beta`, `dCutoff`). The response is `{status: "ok", side, angles,
series?}` where `angles` holds `knee`, `hip`, `shoulder`, `elbow`, `back` and
`ankle` in degrees, or `null` when a required joint is missing. Knee, hip,
shoulder, elbow and ankle are interior angles; `back` is hip-to-shoulder
against horizontal. Invalid input throws.

`analyzeFit` is implemented (see `core/src/fit`). Its request has `frames` in
the `computeAngles` format (at least two) plus the same optional `side`,
`minConfidence` and `smoothing`, and optional `targets`, a map of metric name
to `{min, max}` degrees that overrides the defaults. It smooths the series,
finds bottom dead centre (ankle lowest relative to the hip) and top dead
centre, drops the partial first and last strokes, and measures each BDC-to-BDC
cycle: `kneeExtensionBdc`, `kneeFlexionTdc`, `hipAngleRange`, `torsoAngle`,
`elbowAngle` and `shoulderAngle`. The response is `{status: "ok", side,
cycleCount, cadenceRpm, cycles, report, summary}`. `report[metric]` holds the
median `value`, its `target` and a `status` of `low`, `in_range`, `high` or
`unknown`; `summary.overall` is `good`, `needs_adjustment` or
`insufficient_data`. Default targets and their sources are documented in
`core/src/fit/targets.ts`. `npm run web:dev` serves a page in `web/` that
renders the report from a recorded keypoint JSON file
(`web/sample-keypoints.json`), so no camera is needed. Invalid input throws.

The other two operations are still placeholders. Each takes a JSON string containing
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
