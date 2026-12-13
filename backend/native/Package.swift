// swift-tools-version: 5.9
/*
 * Name:         Package.swift
 * Description:  macOS-only native helpers for the StyleView backend.
 *               scan-reconstruct — Apple PhotogrammetrySession → USDZ (macOS 13+).
 *               tattoo-cutout — Apple Vision foreground mask → PNG (Vision path
 *               needs macOS 14+; the colour-key path still builds on 13).
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-06  Added the tattoo-cutout executable.
 *               2026-12-13  Full prologue.
 * Preconditions:  Swift tools 5.9 and the macOS 13 SDK.
 * Postconditions: `swift build -c release` produces both CLI binaries under
 *                 .build/release/.
 * Errors:       An older SDK fails the package build before either tool runs.
 */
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
