import AppKit
import Vision

let image = NSImage(contentsOfFile: CommandLine.arguments[1])
var rect = NSRect.zero
guard let cgImage = image?.cgImage(forProposedRect: &rect, context: nil, hints: nil) else {
    exit(1)
}
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
try VNImageRequestHandler(cgImage: cgImage).perform([request])
for observation in request.results ?? [] {
    if let text = observation.topCandidates(1).first?.string { print(text) }
}
