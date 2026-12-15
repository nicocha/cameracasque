import ExpoModulesCore
import NetworkExtension

public class CameraToolsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CameraTools")

    Constant("canJoin") { true }

    // Needs the Hotspot Configuration entitlement (app.json). iOS asks the user to confirm the first time.
    AsyncFunction("join") { (ssid: String, prefix: Bool, password: String) async throws in
      let config = prefix
        ? NEHotspotConfiguration(ssidPrefix: ssid, passphrase: password, isWEP: false)
        : NEHotspotConfiguration(ssid: ssid, passphrase: password, isWEP: false)
      do {
        try await NEHotspotConfigurationManager.shared.apply(config)
      } catch let e as NSError
        where e.domain == NEHotspotConfigurationErrorDomain
        && e.code == NEHotspotConfigurationError.alreadyAssociated.rawValue {
        // already on it
      }
    }
  }
}
