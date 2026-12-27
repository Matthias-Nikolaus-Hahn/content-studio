// Personenmaske mit Apple Vision (macOS 12+). Liest rohe RGBA-Bilder (breite × hoehe) von stdin,
// schreibt je Bild eine Graustufenmaske (gray8, gleiche Größe) nach stdout. Aufruf: maske <breite> <hoehe>
import Foundation
import Vision
import CoreImage

let a = CommandLine.arguments
guard a.count == 3, let w = Int(a[1]), let h = Int(a[2]) else {
  FileHandle.standardError.write("Aufruf: maske <breite> <hoehe>\n".data(using: .utf8)!); exit(2)
}
let groesse = w * h * 4
let ein = FileHandle.standardInput
let aus = FileHandle.standardOutput
let ctx = CIContext(options: [.workingColorSpace: NSNull()])
let folge = VNSequenceRequestHandler()
let anfrage = VNGeneratePersonSegmentationRequest()
anfrage.qualityLevel = .accurate
anfrage.outputPixelFormat = kCVPixelFormatType_OneComponent8
var maske = [UInt8](repeating: 0, count: w * h)

while true {
  var daten = Data()
  while daten.count < groesse {
    let teil = ein.readData(ofLength: groesse - daten.count)
    if teil.isEmpty { break }
    daten.append(teil)
  }
  if daten.count < groesse { break }
  let bild = CIImage(bitmapData: daten, bytesPerRow: w * 4, size: CGSize(width: w, height: h), format: .RGBA8, colorSpace: nil)
  try folge.perform([anfrage], on: bild)
  guard let puffer = anfrage.results?.first?.pixelBuffer else { aus.write(Data(maske)); continue }
  let m = CIImage(cvPixelBuffer: puffer)
  let s = m.transformed(by: CGAffineTransform(scaleX: CGFloat(w) / m.extent.width, y: CGFloat(h) / m.extent.height))
  maske.withUnsafeMutableBytes { p in
    ctx.render(s, toBitmap: p.baseAddress!, rowBytes: w, bounds: CGRect(x: 0, y: 0, width: w, height: h), format: .L8, colorSpace: nil)
  }
  aus.write(Data(maske))
}
