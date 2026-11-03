import Foundation
import AVFoundation
@main struct Main {
 static func main() async {
  do {
   let asset = AVURLAsset(url: URL(fileURLWithPath: CommandLine.arguments[1]))
   let tracks = try await asset.loadTracks(withMediaType: .audio)
   let group = try await asset.loadMediaSelectionGroup(for: .audible)
   let item = AVPlayerItem(asset: asset)
   let selected = group.flatMap { item.currentMediaSelection.selectedMediaOption(in: $0) }
   print("audio_tracks=\(tracks.count) options=\(group?.options.count ?? 0)")
   for (index, option) in (group?.options ?? []).enumerated() {
    let metadata = option.commonMetadata.compactMap { $0.value as? String }.joined(separator: ",")
    print("option=\(index) language=\(option.extendedLanguageTag ?? "") name=\(option.displayName) selected=\(option == selected) metadata=\(metadata)")
   }
   if let group {
    for (index, option) in group.options.enumerated() {
     await item.select(option, in: group)
     print("select=\(index) success=\(item.currentMediaSelection.selectedMediaOption(in: group) == option)")
    }
   }
  } catch { fputs("error: \(error)\n", stderr); exit(1) }
 }
}
