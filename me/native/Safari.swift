import SafariServices

class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let input = context.inputItems.first as? NSExtensionItem
        let message = input?.userInfo?[SFExtensionMessageKey] as? [String: Any] ?? [:]
        let bytes = try? JSONSerialization.data(withJSONObject: message)
        Task {
            let result = NSExtensionItem()
            let response = await MEKeychain.handle(bytes ?? Data())
            result.userInfo = [SFExtensionMessageKey: response]
            context.completeRequest(returningItems: [result])
        }
    }
}
