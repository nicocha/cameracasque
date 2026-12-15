import AVFoundation
import ExpoModulesCore
import NetworkExtension

struct TrimError: LocalizedError {
  var errorDescription: String? { "Couldn't cut the video" }
}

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

    // Cuts [start, end] s out of a local video without re-encoding (from the keyframe before `start`).
    // Returns the new file's URL, in the caches folder; the caller deletes it.
    AsyncFunction("trim") { (src: URL, start: Double, end: Double) async throws -> String in
      let asset = AVURLAsset(url: src)
      guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetPassthrough) else {
        throw TrimError()
      }
      let type: AVFileType = src.pathExtension.lowercased() == "mov" ? .mov : .mp4
      let out = FileManager.default.temporaryDirectory
        .appendingPathComponent("\(src.deletingPathExtension().lastPathComponent)-clip")
        .appendingPathExtension(src.pathExtension)
      try? FileManager.default.removeItem(at: out)
      session.timeRange = CMTimeRange(
        start: CMTime(seconds: start, preferredTimescale: 600),
        end: CMTime(seconds: end, preferredTimescale: 600)
      )
      if #available(iOS 18, *) {
        try await session.export(to: out, as: type)
      } else {
        session.outputURL = out
        session.outputFileType = type
        await session.export()
        if session.status != .completed { throw session.error ?? TrimError() }
      }
      return out.absoluteString
    }
  }
}
