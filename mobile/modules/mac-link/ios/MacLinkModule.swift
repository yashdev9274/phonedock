import ExpoModulesCore
import UIKit

private struct BadKey: Error {}

public final class MacLinkModule: Module {
  private var server: MacLinkServer?

  public func definition() -> ModuleDefinition {
    Name("MacLink")

    Events("onConnected", "onMessage", "onDisconnected", "onBlocked")

    Constant("deviceName") { UIDevice.current.name }

    AsyncFunction("start") { (phoneId: String, phoneName: String, macId: String, key: String) in
      let base64 = key.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
      let padding = String(repeating: "=", count: (4 - base64.count % 4) % 4)
      guard let key = Data(base64Encoded: base64 + padding) else { throw BadKey() }
      self.server?.close()
      let next = MacLinkServer(phoneId: phoneId, phoneName: phoneName, macId: macId, key: key) { [weak self] event in
        self?.report(event)
      }
      self.server = next
      next.start()
    }

    AsyncFunction("stop") {
      self.server?.close()
      self.server = nil
    }

    Function("send") { (text: String) in
      self.server?.send(text)
    }

    OnDestroy {
      self.server?.close()
    }
  }

  private func report(_ event: MacLinkServer.Event) {
    switch event {
    case .connected(let macName): sendEvent("onConnected", ["name": macName])
    case .message(let text): sendEvent("onMessage", ["text": text])
    case .disconnected: sendEvent("onDisconnected")
    case .blocked: sendEvent("onBlocked")
    }
  }
}
