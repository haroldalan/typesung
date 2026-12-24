// swiftc -O tools/score/see.swift -o see && ./see <dir of pictures> ...: what Apple's own eyes find in the bare film, not the
// extension's: <dir>/seen.json, for every picture the faces, the writing, and a coarse map of the people. All parts of the picture, from its top left.
import Foundation
import Vision
import CoreImage
import ImageIO

let W = 64, H = 36
func r(_ x: CGFloat) -> Double { (Double(x) * 1000).rounded() / 1000 }
func box(_ b: CGRect) -> [Double] { [r(b.minX), r(1 - b.maxY), r(b.width), r(b.height)] }

for dir in CommandLine.arguments.dropFirst() {
  let out = dir + "/seen.json"
  if FileManager.default.fileExists(atPath: out) { continue }
  let files = ((try? FileManager.default.contentsOfDirectory(atPath: dir)) ?? []).filter { $0.hasSuffix(".jpg") }.sorted()
  var rows = [[String: Any]?](repeating: nil, count: files.count)
  // One at a time: many at once wait for each other for ever. Start several of this program instead.
  for i in 0..<files.count { autoreleasepool {
    guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: dir + "/" + files[i]) as CFURL, nil), let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { return }
    let faces = VNDetectFaceRectanglesRequest(), people = VNGeneratePersonSegmentationRequest(), text = VNRecognizeTextRequest()
    people.qualityLevel = .balanced; people.outputPixelFormat = kCVPixelFormatType_OneComponent8
    // The careful reader never came back on this Mac. The fast one knows only our letters.
    text.recognitionLevel = .fast; text.usesLanguageCorrection = false
    // Writing stays for a while: one picture in three is enough.
    try? VNImageRequestHandler(cgImage: img).perform(i % 3 == 0 ? [faces, people, text] : [faces, people])
    var map = [Int](repeating: 0, count: W * H)
    if let p = people.results?.first?.pixelBuffer {
      CVPixelBufferLockBaseAddress(p, .readOnly); let w = CVPixelBufferGetWidth(p), h = CVPixelBufferGetHeight(p), row = CVPixelBufferGetBytesPerRow(p), a = CVPixelBufferGetBaseAddress(p)!.assumingMemoryBound(to: UInt8.self)
      for y in 0..<H { for x in 0..<W { var n = 0, k = 0; for v in stride(from: y * h / H, to: max(y * h / H + 1, (y + 1) * h / H), by: 2) { for u in stride(from: x * w / W, to: max(x * w / W + 1, (x + 1) * w / W), by: 2) { n += Int(a[v * row + u]); k += 1 } }; map[y * W + x] = n / max(1, k) > 127 ? 1 : 0 } }
      CVPixelBufferUnlockBaseAddress(p, .readOnly)
    }
    let words = (text.results ?? []).compactMap { o -> [Any]? in guard let c = o.topCandidates(1).first, c.confidence >= 0.4, c.string.count >= 3 else { return nil }; return box(o.boundingBox) + [c.string] }
    var one: [String: Any] = ["t": Double(files[i].dropLast(4)) ?? 0, "faces": (faces.results ?? []).filter { $0.confidence > 0.6 }.map { box($0.boundingBox) }, "people": map.map(String.init).joined()]
    if i % 3 == 0 { one["text"] = words }
    rows[i] = one
  } }
  try! JSONSerialization.data(withJSONObject: rows.compactMap { $0 }).write(to: URL(fileURLWithPath: out))
  print(dir, files.count)
}
