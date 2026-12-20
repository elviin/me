import Foundation
import LocalAuthentication
import Security

struct Amounts: Codable, Equatable {
    let income: Double
    let costs: Double

    var valid: Bool {
        income.isFinite && costs.isFinite && income > costs && costs >= 0
    }
}

struct VaultRequest: Decodable {
    // Separate verbs ensure older helpers reject Private requests.
    enum Action: String, Decodable {
        case read, write, remove
        case privateRead, privateWrite, privateRemove, privateRate
    }
    let action: Action
    let id: UUID
    let amounts: Amounts?
    let minutes: Double?
    let language: String?

    // Keep the text of the system prompt under native control.
    var reason: String {
        let save = action == .privateWrite
        switch language {
        case "cs": return save ? "Uložit soukromý rozpočet ME" : "Odemknout soukromý rozpočet ME"
        case "de": return save ? "Privates ME-Budget speichern" : "Privates ME-Budget entsperren"
        case "fr": return save ? "Enregistrer votre budget privé ME" : "Déverrouiller votre budget privé ME"
        case "zh": return save ? "保存 ME 私密预算" : "解锁 ME 私密预算"
        case "es": return save ? "Guardar tu presupuesto privado de ME" : "Desbloquear tu presupuesto privado de ME"
        case "ar": return save ? "حفظ ميزانية ME الخاصة" : "فتح ميزانية ME الخاصة"
        default: return save ? "Save your private ME budget" : "Unlock your private ME budget"
        }
    }
}

enum MEKeychain {
    // Separate services keep the ordinary read path away from Private values.
    private enum Entry: String {
        case secure = "io.github.elviin.me.budget"
        case locked = "io.github.elviin.me.budget.private"
        case rate = "io.github.elviin.me.budget.rate"

        func query(_ id: UUID) -> [String: Any] {
            [kSecClass as String: kSecClassGenericPassword,
             kSecAttrService as String: rawValue,
             kSecAttrAccount as String: id.uuidString,
             kSecAttrSynchronizable as String: false]
        }

        func read(_ id: UUID, context: LAContext? = nil) -> Data? {
            var fields = query(id)
            fields[kSecReturnData as String] = true
            fields[kSecMatchLimit as String] = kSecMatchLimitOne
            #if os(iOS)
            if let context { fields[kSecUseAuthenticationContext as String] = context }
            #endif
            var item: CFTypeRef?
            guard SecItemCopyMatching(fields as CFDictionary, &item) == errSecSuccess else { return nil }
            return item as? Data
        }

        func add(_ id: UUID, bytes: Data, context: LAContext? = nil) -> Bool {
            var fields = query(id)
            #if os(iOS)
            if self == .locked {
                guard let access = SecAccessControlCreateWithFlags(nil,
                    kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .userPresence, nil) else { return false }
                fields[kSecAttrAccessControl as String] = access
            } else {
                fields[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            }
            #endif
            fields[kSecValueData as String] = bytes
            guard SecItemAdd(fields as CFDictionary, nil) == errSecSuccess else { return false }
            if read(id, context: context) == bytes { return true }
            _ = remove(id)
            return false
        }

        func remove(_ id: UUID) -> Bool {
            let status = SecItemDelete(query(id) as CFDictionary)
            return status == errSecSuccess || status == errSecItemNotFound
        }
    }

    private static func authenticate(_ context: LAContext, reason: String) async -> Bool {
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else { return false }
        return (try? await context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason)) == true
    }

    static func handle(_ data: Data) async -> [String: Any] {
        let failure = ["ok": false]
        guard data.count <= 4096,
              let request = try? JSONDecoder().decode(VaultRequest.self, from: data) else { return failure }
        let id = request.id
        let context = LAContext()
        defer { context.invalidate() }
        switch request.action {
        case .write, .privateWrite:
            guard let amounts = request.amounts, amounts.valid,
                  let bytes = try? JSONEncoder().encode(amounts) else { return failure }
            if request.action == .write { return ["ok": Entry.secure.add(id, bytes: bytes)] }
            guard let minutes = request.minutes, minutes.isFinite, minutes > 0, minutes <= 744 * 60 else { return failure }
            let hourly = (amounts.income - amounts.costs) * 60 / minutes
            guard hourly.isFinite, hourly > 0, let rate = try? JSONEncoder().encode(hourly),
                  await authenticate(context, reason: request.reason),
                  Entry.locked.add(id, bytes: bytes, context: context) else { return failure }
            guard Entry.rate.add(id, bytes: rate) else {
                _ = Entry.locked.remove(id)
                return failure
            }
            return ["ok": true, "verified": true]
        case .privateRate:
            guard let bytes = Entry.rate.read(id),
                  let hourly = try? JSONDecoder().decode(Double.self, from: bytes),
                  hourly.isFinite, hourly > 0 else { return failure }
            return ["ok": true, "hourly": hourly]
        case .read, .privateRead:
            let locked = request.action == .privateRead
            if locked {
                guard await authenticate(context, reason: request.reason) else { return failure }
            }
            let entry: Entry = locked ? .locked : .secure
            guard let bytes = entry.read(id, context: context),
                  let amounts = try? JSONDecoder().decode(Amounts.self, from: bytes),
                  amounts.valid else { return failure }
            return ["ok": true, "income": amounts.income, "costs": amounts.costs]
        case .remove:
            return ["ok": Entry.secure.remove(id)]
        case .privateRemove:
            // Cleanup of a retired or uncommitted record never returns any data.
            let removed = Entry.locked.remove(id)
            return ["ok": Entry.rate.remove(id) && removed]
        }
    }
}
