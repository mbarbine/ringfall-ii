// Optional macOS worker. No file names, models, identities or networking.
// Standard input is a bounded sequence of display-oriented RGBA frames.
import Foundation
import Vision
import CoreGraphics

let arguments = CommandLine.arguments
guard arguments.count == 3, let width = Int(arguments[1]), let height = Int(arguments[2]),
      (32...1920).contains(width), (32...1920).contains(height) else { exit(2) }
let joints: [VNHumanBodyPoseObservation.JointName] = [
    .root, .neck, .nose, .leftShoulder, .leftElbow, .leftWrist,
    .rightShoulder, .rightElbow, .rightWrist, .leftHip, .leftKnee,
    .leftAnkle, .rightHip, .rightKnee, .rightAnkle
]
let bytes = width * height * 4
let input = FileHandle.standardInput
let detector = VNDetectHumanBodyPoseRequest()
detector.revision = VNDetectHumanBodyPoseRequestRevision1

func observe(_ frame: Data) throws {
    guard let provider = CGDataProvider(data: frame as CFData),
          let image = CGImage(width: width, height: height, bitsPerComponent: 8,
             bitsPerPixel: 32, bytesPerRow: 4 * width, space: CGColorSpaceCreateDeviceRGB(),
             bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue),
             provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent)
    else { exit(3) }
    try VNImageRequestHandler(cgImage: image, orientation: .up).perform([detector])
    // The caller handles ambiguity. Never convert one person to a second actor.
    let observations = try (detector.results ?? []).prefix(3).map { person -> [[Double]?] in
        let points = try person.recognizedPoints(.all)
        return joints.map { name -> [Double]? in
            guard let point = points[name], point.confidence >= 0.25,
                  (0...1).contains(point.location.x), (0...1).contains(point.location.y) else { return nil }
            return [Double(point.location.x) * Double(width),
                    (1 - Double(point.location.y)) * Double(height),
                    Double(point.confidence)]
        }
    }
    let line = try JSONEncoder().encode(observations)
    FileHandle.standardOutput.write(line + Data([10]))
}
for _ in 0...900 {
    var buffer = Data()
    while buffer.count < bytes {
        guard let chunk = try input.read(upToCount: bytes - buffer.count), !chunk.isEmpty
        else { exit(buffer.isEmpty ? 0 : 4) }
        buffer.append(chunk)
    }
    try autoreleasepool { try observe(buffer) }
}
exit(5)
