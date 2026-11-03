import Foundation
import CoreMedia
let input = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
let declared = try JSONSerialization.jsonObject(with: input) as! [String: Any]
let values = declared["requestedSeconds"] as! [Double]
let rows = values.map { requested -> [String: Any] in
    let seekTime = Float(requested)
    let cmSeekTime = CMTimeMakeWithSeconds(Float64(seekTime), preferredTimescale: 1000)
    let currentTime = Float(CMTimeGetSeconds(cmSeekTime))
    return ["requestedSeconds": requested, "floatTarget": Double(seekTime),
            "nativeValue": cmSeekTime.value, "nativeScale": cmSeekTime.timescale,
            "publicPosition": Double(currentTime)]
}
let output = try JSONSerialization.data(withJSONObject: rows, options: [.prettyPrinted, .sortedKeys])
try (output + Data([10])).write(to: URL(fileURLWithPath: CommandLine.arguments[2]))
print("\(rows.count) actual CoreMedia conversion cases")
