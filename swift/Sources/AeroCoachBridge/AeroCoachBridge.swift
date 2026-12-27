import Foundation
import JavaScriptCore

public struct CoreRequest: Codable, Equatable {
    public let values: [Double]

    public init(values: [Double]) {
        self.values = values
    }
}

public struct CoreResponse: Codable, Equatable {
    public enum Status: String, Codable {
        case placeholder
    }

    public let status: Status
    public let values: [Double]
}

public struct Keypoint: Codable, Equatable {
    public let x: Double
    public let y: Double
    public let confidence: Double

    public init(x: Double, y: Double, confidence: Double) {
        self.x = x
        self.y = y
        self.confidence = confidence
    }
}

public struct SideJoints: Codable, Equatable {
    public var ear: Keypoint?
    public var shoulder: Keypoint?
    public var elbow: Keypoint?
    public var wrist: Keypoint?
    public var hip: Keypoint?
    public var knee: Keypoint?
    public var ankle: Keypoint?
    public var heel: Keypoint?
    public var toe: Keypoint?

    public init(
        ear: Keypoint? = nil, shoulder: Keypoint? = nil, elbow: Keypoint? = nil,
        wrist: Keypoint? = nil, hip: Keypoint? = nil, knee: Keypoint? = nil,
        ankle: Keypoint? = nil, heel: Keypoint? = nil, toe: Keypoint? = nil
    ) {
        self.ear = ear
        self.shoulder = shoulder
        self.elbow = elbow
        self.wrist = wrist
        self.hip = hip
        self.knee = knee
        self.ankle = ankle
        self.heel = heel
        self.toe = toe
    }
}

public struct Skeleton: Codable, Equatable {
    public var left: SideJoints?
    public var right: SideJoints?

    public init(left: SideJoints? = nil, right: SideJoints? = nil) {
        self.left = left
        self.right = right
    }
}

public struct Frame: Codable, Equatable {
    public let timestamp: Double
    public let skeleton: Skeleton

    public init(timestamp: Double, skeleton: Skeleton) {
        self.timestamp = timestamp
        self.skeleton = skeleton
    }
}

public struct SmoothingOptions: Codable, Equatable {
    public var minCutoff: Double?
    public var beta: Double?
    public var dCutoff: Double?

    public init(minCutoff: Double? = nil, beta: Double? = nil, dCutoff: Double? = nil) {
        self.minCutoff = minCutoff
        self.beta = beta
        self.dCutoff = dCutoff
    }
}

/// Provide exactly one of `skeleton` or `frames`. `side` is "left", "right" or "auto".
public struct AngleRequest: Codable, Equatable {
    public var skeleton: Skeleton?
    public var frames: [Frame]?
    public var side: String?
    public var minConfidence: Double?
    public var smoothing: SmoothingOptions?

    public init(
        skeleton: Skeleton? = nil, frames: [Frame]? = nil, side: String? = nil,
        minConfidence: Double? = nil, smoothing: SmoothingOptions? = nil
    ) {
        self.skeleton = skeleton
        self.frames = frames
        self.side = side
        self.minConfidence = minConfidence
        self.smoothing = smoothing
    }
}

/// Angles in degrees; nil when a required joint is missing or low confidence.
public struct AngleSet: Codable, Equatable {
    public let knee: Double?
    public let hip: Double?
    public let shoulder: Double?
    public let elbow: Double?
    public let back: Double?
    public let ankle: Double?
}

public struct AngleResponse: Codable, Equatable {
    public let status: String
    public let side: String
    public let angles: AngleSet
    public let series: [AngleSet]?
}

public enum CoreOperation: String {
    case computeAngles
    case analyzeFit
    case generateCoachingCue
    case simulateAero
}

public enum BridgeError: Error {
    case contextCreationFailed
    case javaScript(String)
    case missingOperation(String)
    case invalidResponse
}

public final class AeroCoachBridge {
    private let context: JSContext

    public init(bundleURL: URL) throws {
        let source = try String(contentsOf: bundleURL, encoding: .utf8)
        guard let context = JSContext() else {
            throw BridgeError.contextCreationFailed
        }
        self.context = context
        context.evaluateScript(source)
        try checkException()
    }

    public func computeAngles(_ request: AngleRequest) throws -> AngleResponse {
        try invoke(.computeAngles, request: request)
    }

    public func call(_ operation: CoreOperation, request: CoreRequest) throws -> CoreResponse {
        try invoke(operation, request: request)
    }

    private func invoke<Request: Encodable, Response: Decodable>(
        _ operation: CoreOperation, request: Request
    ) throws -> Response {
        let data = try JSONEncoder().encode(request)
        guard let json = String(data: data, encoding: .utf8) else {
            throw BridgeError.invalidResponse
        }
        let output = try callJSON(operation, json: json)
        guard let outputData = output.data(using: .utf8) else {
            throw BridgeError.invalidResponse
        }
        return try JSONDecoder().decode(CoreResponse.self, from: outputData)
    }

    /// Calls an operation with a raw JSON request and returns the raw JSON response.
    public func callJSON(_ operation: CoreOperation, json: String) throws -> String {
        context.exception = nil
        guard let api = context.objectForKeyedSubscript("AeroCoachCore"),
              !api.isUndefined, !api.isNull,
              let function = api.objectForKeyedSubscript(operation.rawValue),
              !function.isUndefined, !function.isNull else {
            try checkException()
            throw BridgeError.missingOperation(operation.rawValue)
        }
        let result = function.call(withArguments: [json])
        try checkException()
        guard let result, result.isString, let output = result.toString() else {
            throw BridgeError.invalidResponse
        }
        return output
    }

    private func checkException() throws {
        if let exception = context.exception, !exception.isUndefined, !exception.isNull {
            throw BridgeError.javaScript(exception.toString() ?? "Unknown JavaScript error")
        }
    }
}
