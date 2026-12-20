import Foundation

// Run explicitly on macOS. A random ID isolates this check from saved budgets.
@main
struct KeychainCheck {
    static func main() async throws {
        let id = UUID().uuidString
        func call(_ action: String) async throws -> [String: Any] {
            let input: [String: Any] = [
                "action": action, "id": id, "amounts": ["income": 10.25, "costs": 2.50]
            ]
            return await MEKeychain.handle(try JSONSerialization.data(withJSONObject: input))
        }
        let write = try await call("write")
        guard write["ok"] as? Bool == true else { throw Failure.write }
        let read = try await call("read")
        let rate = try await call("privateRate")
        let removed = try await call("remove")
        guard rate["ok"] as? Bool == false else { throw Failure.read }
        guard read["income"] as? Double == 10.25, read["costs"] as? Double == 2.50 else { throw Failure.read }
        guard removed["ok"] as? Bool == true,
              try await call("read")["ok"] as? Bool == false else { throw Failure.remove }
        print("Keychain write, read and removal passed")
    }
    enum Failure: Error { case write, read, remove }
}
