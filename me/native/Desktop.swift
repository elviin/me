import Foundation
import Security

@main
struct NativeHost {
    // Refuse direct command-line use, even if an origin argument is supplied.
    static func trustedBrowser() -> Bool {
        let parent = [kSecGuestAttributePid as String: getppid()]
        let rule = """
        anchor apple generic and (
          (identifier "com.google.Chrome" and certificate leaf[subject.OU] = "EQHXZ8M8AV") or
          (identifier "com.microsoft.edgemac" and certificate leaf[subject.OU] = "UBF8T346G9")
        )
        """
        var code: SecCode?
        var requirement: SecRequirement?
        guard SecCodeCopyGuestWithAttributes(nil, parent as CFDictionary, [], &code) == errSecSuccess,
              let code,
              SecRequirementCreateWithString(rule as CFString, [], &requirement) == errSecSuccess,
              let requirement else { return false }
        return SecCodeCheckValidity(code, [], requirement) == errSecSuccess
    }

    static func main() async {
        guard CommandLine.arguments.count > 1, CommandLine.arguments[1] == allowedOrigin,
              trustedBrowser() else { return }
        let input = FileHandle.standardInput
        let header = input.readData(ofLength: 4)
        guard header.count == 4 else { return }
        let size = Int(header.withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) })
        guard (1...4096).contains(size) else { return }
        let request = input.readData(ofLength: size)
        guard request.count == size else { return }
        let response = await MEKeychain.handle(request)
        guard let reply = try? JSONSerialization.data(withJSONObject: response) else { return }
        var length = UInt32(reply.count)
        let output = FileHandle.standardOutput
        output.write(Data(bytes: &length, count: 4))
        output.write(reply)
    }
}
