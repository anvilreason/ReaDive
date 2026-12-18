// ReaDive on-device OCR helper (Apple Vision). Long-lived process.
// Protocol: stdin receives frames as [4-byte big-endian length][image bytes].
// For each frame it writes one JSON line to stdout:
//   {"ms":123,"w":1440,"h":900,"lines":[{"t":"发送","x":0.1,"y":0.2,"w":0.05,"h":0.02,"c":0.98}, ...]}
// Coordinates are normalized to the image, origin top-left.
import Foundation
import Vision
import CoreGraphics
import CoreText
import ImageIO

setvbuf(stdout, nil, _IOLBF, 0)
let input = FileHandle.standardInput

func readExactly(_ count: Int) -> Data? {
  var data = Data()
  while data.count < count {
    let chunk = input.readData(ofLength: count - data.count)
    if chunk.isEmpty { return nil }
    data.append(chunk)
  }
  return data
}

func emit(_ object: [String: Any]) {
  if let json = try? JSONSerialization.data(withJSONObject: object),
     let line = String(data: json, encoding: .utf8) {
    print(line)
  }
}

let languages = ["zh-Hans", "zh-Hant", "en-US"]

// Load the recognition models once at launch so the first real read is fast.
func warmUp() {
  let width = 360, height = 90
  guard let ctx = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpaceCreateDeviceRGB(),
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return }
  ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
  ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
  let font = CTFontCreateWithName("PingFangSC-Regular" as CFString, 34, nil)
  let attrs: [NSAttributedString.Key: Any] = [
    NSAttributedString.Key(kCTFontAttributeName as String): font,
    NSAttributedString.Key(kCTForegroundColorAttributeName as String): CGColor(red: 0, green: 0, blue: 0, alpha: 1),
  ]
  let line = CTLineCreateWithAttributedString(NSAttributedString(string: "ReaDive 预热 发送", attributes: attrs))
  ctx.textPosition = CGPoint(x: 12, y: 28)
  CTLineDraw(line, ctx)
  guard let image = ctx.makeImage() else { return }
  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.usesLanguageCorrection = false
  request.recognitionLanguages = languages
  try? VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
}
warmUp()
print("{\"ready\":true}")

while true {
  guard let header = readExactly(4) else { break }
  let length = header.withUnsafeBytes { raw -> Int in
    let b = raw.bindMemory(to: UInt8.self)
    return Int(b[0]) << 24 | Int(b[1]) << 16 | Int(b[2]) << 8 | Int(b[3])
  }
  if length <= 0 || length > 64_000_000 { break }
  guard let bytes = readExactly(length) else { break }
  let start = Date()
  guard let source = CGImageSourceCreateWithData(bytes as CFData, nil),
        let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
    emit(["error": "decode"])
    continue
  }
  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.usesLanguageCorrection = false
  request.recognitionLanguages = languages
  request.minimumTextHeight = 0.008
  let handler = VNImageRequestHandler(cgImage: image, options: [:])
  var lines: [[String: Any]] = []
  do {
    try handler.perform([request])
    for observation in request.results ?? [] {
      guard let best = observation.topCandidates(1).first else { continue }
      let box = observation.boundingBox
      lines.append([
        "t": best.string,
        "x": Double(box.minX),
        "y": Double(1 - box.maxY),
        "w": Double(box.width),
        "h": Double(box.height),
        "c": Double(best.confidence),
      ])
    }
  } catch {
    emit(["error": "vision"])
    continue
  }
  emit([
    "ms": Int(Date().timeIntervalSince(start) * 1000),
    "w": image.width,
    "h": image.height,
    "lines": lines,
  ])
}
