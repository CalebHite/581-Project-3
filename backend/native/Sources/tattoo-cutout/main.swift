/*
 * Name:         main.swift
 * Description:  tattoo-cutout CLI. Removes the background from one tattoo picture.
 *               Usage: tattoo-cutout <input image> <output.png>
 *               Strategy (on device, no paid API):
 *               1. Input already transparent → keep it ("alpha").
 *               2. macOS 14+: Apple Vision foreground mask ("vision"). Rejected
 *                  when the mask covers almost nothing or almost everything.
 *               3. Colour key against the average border colour ("key").
 *               The result is cropped to visible pixels, capped at 1024 px on
 *               the longest side, and written as an RGBA PNG. Success prints
 *               one JSON line: {"method":..,"width":..,"height":..}.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue. Existing block comments kept.
 * Preconditions:  A readable JPEG, PNG, HEIC, WebP, or GIF. Vision needs macOS 14+.
 * Postconditions: output.png exists and one JSON object is on stdout.
 * Errors:       Messages go to stderr and the process exits 1. A message that
 *               starts with BAD_IMAGE: means the picture itself is unusable.
 *               Missing arguments exit 2.
 */
import CoreImage
import CoreVideo
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

let maxSide: CGFloat = 1024
let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
let ciContext = CIContext(options: [.workingColorSpace: srgb])

struct CutoutError: Error, CustomStringConvertible {
    let description: String
}

/// Premultiplied RGBA8 pixels, row 0 = top of the image.
struct Bitmap {
    var width: Int
    var height: Int
    var px: [UInt8]
}

func loadImage(_ url: URL) throws -> CGImage {
    guard var img = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]) else {
        throw CutoutError(description: "BAD_IMAGE: could not read that picture")
    }
    let longest = max(img.extent.width, img.extent.height)
    guard longest >= 16 else { throw CutoutError(description: "BAD_IMAGE: picture is too small") }
    if longest > maxSide {
        img = img.applyingFilter("CILanczosScaleTransform", parameters: [
            kCIInputScaleKey: maxSide / longest,
            kCIInputAspectRatioKey: 1.0,
        ])
    }
    let rect = img.extent.integral
    guard let cg = ciContext.createCGImage(img, from: rect, format: .RGBA8, colorSpace: srgb) else {
        throw CutoutError(description: "BAD_IMAGE: could not decode that picture")
    }
    return cg
}

func bitmap(from cg: CGImage) -> Bitmap {
    let w = cg.width, h = cg.height
    var px = [UInt8](repeating: 0, count: w * h * 4)
    px.withUnsafeMutableBytes { buf in
        let c = CGContext(
            data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
            space: srgb, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        c.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
    }
    return Bitmap(width: w, height: h, px: px)
}

func cgImage(from b: Bitmap) throws -> CGImage {
    guard let provider = CGDataProvider(data: Data(b.px) as CFData),
        let img = CGImage(
            width: b.width, height: b.height, bitsPerComponent: 8, bitsPerPixel: 32,
            bytesPerRow: b.width * 4, space: srgb,
            bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
            provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent)
    else { throw CutoutError(description: "could not build output image") }
    return img
}

/// True when more than 1% of pixels are already see-through.
func hasTransparency(_ b: Bitmap) -> Bool {
    var clear = 0
    var i = 3
    while i < b.px.count {
        if b.px[i] < 250 { clear += 1 }
        i += 4
    }
    return Double(clear) / Double(b.width * b.height) > 0.01
}

@available(macOS 14.0, *)
func visionCutout(_ cg: CGImage) -> Bitmap? {
    let handler = VNImageRequestHandler(cgImage: cg, options: [:])
    let request = VNGenerateForegroundInstanceMaskRequest()
    do { try handler.perform([request]) } catch { return nil }
    guard let obs = request.results?.first, !obs.allInstances.isEmpty,
        let mask = try? obs.generateScaledMaskForImage(forInstances: obs.allInstances, from: handler)
    else { return nil }

    CVPixelBufferLockBaseAddress(mask, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
    let mw = CVPixelBufferGetWidth(mask), mh = CVPixelBufferGetHeight(mask)
    guard mw == cg.width, mh == cg.height, let base = CVPixelBufferGetBaseAddress(mask) else { return nil }
    let rowBytes = CVPixelBufferGetBytesPerRow(mask)

    var b = bitmap(from: cg)
    var covered = 0
    for y in 0..<mh {
        let row = base.advanced(by: y * rowBytes).assumingMemoryBound(to: Float32.self)
        for x in 0..<mw {
            let a = max(0, min(1, row[x]))
            if a > 0.5 { covered += 1 }
            let i = (y * mw + x) * 4
            for c in 0..<4 { b.px[i + c] = UInt8((Float(b.px[i + c]) * a).rounded()) }
        }
    }
    let frac = Double(covered) / Double(mw * mh)
    if frac < 0.002 || frac > 0.92 { return nil }
    return b
}

/// Make pixels close to the average border colour transparent (soft edge between t0 and t1).
func keyCutout(_ cg: CGImage) -> Bitmap {
    var b = bitmap(from: cg)
    let w = b.width, h = b.height
    var sum = (0.0, 0.0, 0.0), n = 0.0
    func sample(_ x: Int, _ y: Int) {
        let i = (y * w + x) * 4
        sum.0 += Double(b.px[i]); sum.1 += Double(b.px[i + 1]); sum.2 += Double(b.px[i + 2]); n += 1
    }
    for x in 0..<w { sample(x, 0); sample(x, h - 1) }
    for y in 0..<h { sample(0, y); sample(w - 1, y) }
    let bg = (sum.0 / n / 255, sum.1 / n / 255, sum.2 / n / 255)

    let t0 = 0.10, t1 = 0.30
    for p in 0..<(w * h) {
        let i = p * 4
        let a0 = Double(b.px[i + 3]) / 255
        if a0 == 0 { continue }
        let r = Double(b.px[i]) / 255 / a0, g = Double(b.px[i + 1]) / 255 / a0, bl = Double(b.px[i + 2]) / 255 / a0
        let d = (((r - bg.0) * (r - bg.0) + (g - bg.1) * (g - bg.1) + (bl - bg.2) * (bl - bg.2)) / 3).squareRoot()
        let k = max(0, min(1, (d - t0) / (t1 - t0)))
        let a = a0 * k
        b.px[i] = UInt8(min(255, (r * a * 255).rounded()))
        b.px[i + 1] = UInt8(min(255, (g * a * 255).rounded()))
        b.px[i + 2] = UInt8(min(255, (bl * a * 255).rounded()))
        b.px[i + 3] = UInt8((a * 255).rounded())
    }
    return b
}

/// Crop to pixels with visible alpha, plus a small padding.
func cropToContent(_ b: Bitmap) throws -> CGImage {
    var minX = b.width, minY = b.height, maxX = -1, maxY = -1
    for y in 0..<b.height {
        for x in 0..<b.width where b.px[(y * b.width + x) * 4 + 3] > 8 {
            minX = min(minX, x); maxX = max(maxX, x); minY = min(minY, y); maxY = max(maxY, y)
        }
    }
    guard maxX >= minX, maxY >= minY else {
        throw CutoutError(description: "BAD_IMAGE: no tattoo found after removing the background")
    }
    let pad = 4
    let rect = CGRect(
        x: max(0, minX - pad), y: max(0, minY - pad),
        width: min(b.width, maxX + pad + 1) - max(0, minX - pad),
        height: min(b.height, maxY + pad + 1) - max(0, minY - pad))
    guard let cropped = try cgImage(from: b).cropping(to: rect) else {
        throw CutoutError(description: "could not crop output image")
    }
    return cropped
}

func writePNG(_ img: CGImage, to url: URL) throws {
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else {
        throw CutoutError(description: "could not create \(url.path)")
    }
    CGImageDestinationAddImage(dest, img, nil)
    guard CGImageDestinationFinalize(dest) else { throw CutoutError(description: "could not write PNG") }
}

let args = CommandLine.arguments
guard args.count >= 3 else {
    fputs("Usage: tattoo-cutout <input image> <output.png>\n", stderr)
    exit(2)
}

// Block: prefer an existing alpha channel, then Vision, then the colour key.
do {
    let cg = try loadImage(URL(fileURLWithPath: args[1]))
    let source = bitmap(from: cg)
    var method = "key"
    var result: Bitmap
    if hasTransparency(source) {
        method = "alpha"
        result = source
    } else if #available(macOS 14.0, *), let v = visionCutout(cg) {
        method = "vision"
        result = v
    } else {
        result = keyCutout(cg)
    }
    let out = try cropToContent(result)
    try writePNG(out, to: URL(fileURLWithPath: args[2]))
    print("{\"method\":\"\(method)\",\"width\":\(out.width),\"height\":\(out.height)}")
} catch {
    fputs("\(error)\n", stderr)
    exit(1)
}
