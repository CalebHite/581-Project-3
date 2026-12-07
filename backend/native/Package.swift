// swift-tools-version: 5.9
// macOS-only native helpers for the StyleView backend:
//   scan-reconstruct — Apple PhotogrammetrySession (Object Capture) → USDZ  (macOS 13+)
//   tattoo-cutout    — Apple Vision foreground mask → transparent PNG       (macOS 14+ for Vision path)
import PackageDescription

let package = Package(
    name: "StyleViewScan",
    platforms: [.macOS(.v13)],
    targets: [
        .executableTarget(
            name: "scan-reconstruct",
            path: "Sources/scan-reconstruct"
        ),
        .executableTarget(
            name: "tattoo-cutout",
            path: "Sources/tattoo-cutout"
        ),
    ]
)
