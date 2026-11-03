import Foundation
import AVFoundation
@main struct Main {
 static func main() async {
  do {
   let asset = AVURLAsset(url: URL(fileURLWithPath: CommandLine.arguments[1]))
   let item = AVPlayerItem(asset: asset)
   for characteristic in [AVMediaCharacteristic.audible, AVMediaCharacteristic.legible] {
    let group = try await asset.loadMediaSelectionGroup(for: characteristic)
    let initial = group.flatMap { item.currentMediaSelection.selectedMediaOption(in: $0) }
    print("\(characteristic.rawValue) options=\(group?.options.count ?? 0) initial=\(initial?.displayName ?? "none")")
    if let group {
     for (index, option) in group.options.enumerated() {
      await item.select(option, in: group)
      print("option=\(index) name=\(option.displayName) language=\(option.extendedLanguageTag ?? "") selected=\(item.currentMediaSelection.selectedMediaOption(in: group) == option)")
     }
     if group.allowsEmptySelection {
      await item.select(nil, in: group)
      print("disable=true success=\(item.currentMediaSelection.selectedMediaOption(in: group) == nil)")
     }
    }
   }
  } catch { fputs("error: \(error)\n", stderr); exit(1) }
 }
}
