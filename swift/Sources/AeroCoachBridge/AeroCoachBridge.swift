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

    public func call(_ operation: CoreOperation, request: CoreRequest) throws -> CoreResponse {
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
