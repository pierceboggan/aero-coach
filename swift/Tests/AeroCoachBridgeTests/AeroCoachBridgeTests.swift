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

        for operation in [CoreOperation.computeAngles, .analyzeFit, .generateCoachingCue, .simulateAero] {
            let response = try bridge.call(operation, request: CoreRequest(values: [1, 2.5]))
            XCTAssertEqual(response.status, .placeholder)
            XCTAssertEqual(response.values, [1, 2.5])
        }
    }
}
