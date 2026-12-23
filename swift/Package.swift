// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "AeroCoachBridge",
    platforms: [.macOS(.v12)],
    products: [.library(name: "AeroCoachBridge", targets: ["AeroCoachBridge"])],
    targets: [
        .target(name: "AeroCoachBridge"),
        .testTarget(name: "AeroCoachBridgeTests", dependencies: ["AeroCoachBridge"])
    ]
)
