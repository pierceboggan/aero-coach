import Foundation
import XCTest
@testable import AeroCoachBridge

final class AeroCoachBridgeTests: XCTestCase {
    func testBundleRoundTripsRequest() throws {
        let repository = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
        let bundleURL = repository.appendingPathComponent("dist/aerocoach-core.js")
        let bridge = try AeroCoachBridge(bundleURL: bundleURL)

        for operation in [CoreOperation.analyzeFit, .generateCoachingCue, .simulateAero] {
            let response = try bridge.call(operation, request: CoreRequest(values: [1, 2.5]))
            XCTAssertEqual(response.status, .placeholder)
            XCTAssertEqual(response.values, [1, 2.5])
        }
    }

    func testComputeAnglesReturnsKneeAngle() throws {
        let repository = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
        let bridge = try AeroCoachBridge(
            bundleURL: repository.appendingPathComponent("dist/aerocoach-core.js"))
        let joints = SideJoints(
            hip: Keypoint(x: 0, y: 0, confidence: 1),
            knee: Keypoint(x: 10, y: 0, confidence: 1),
            ankle: Keypoint(x: 10, y: 10, confidence: 1))
        let response = try bridge.computeAngles(AngleRequest(skeleton: Skeleton(right: joints)))
        XCTAssertEqual(response.status, "ok")
        XCTAssertEqual(response.side, "right")
        XCTAssertEqual(try XCTUnwrap(response.angles.knee), 90, accuracy: 1e-9)
        XCTAssertNil(response.angles.elbow)
    }
}
