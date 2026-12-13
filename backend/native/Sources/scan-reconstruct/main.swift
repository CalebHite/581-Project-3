/*
 * Name:         main.swift
 * Description:  scan-reconstruct CLI. Builds one USDZ from a folder of photos
 *               with Apple PhotogrammetrySession (Object Capture).
 *               Usage: scan-reconstruct <imageFolder> <output.usdz>
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  macOS 13 or newer, Apple silicon, and a folder of overlapping
 *                 photos of a still subject.
 * Postconditions: Writes the USDZ to the output path and prints that path.
 *                 Returns when the model request completes.
 * Errors:       Usage errors exit 1. A session failure (often processError:
 *               not enough overlap, blur, or the subject moved) is printed to
 *               stderr and exits 2. Older than macOS 13 exits 3.
 */
import Foundation
import RealityKit

/// Run one unordered, medium-detail model request and wait until it finishes or fails.
@available(macOS 13.0, *)
func run(input: URL, output: URL) async throws {
    var configuration = PhotogrammetrySession.Configuration()
    // Block: orbit photos have no capture order, so the session must not assume one.
    configuration.sampleOrdering = .unordered

    let session = try PhotogrammetrySession(input: input, configuration: configuration)
    // Block: medium detail is the practical size for a person scanned on a laptop.
    let request = PhotogrammetrySession.Request.modelFile(url: output, detail: .medium)

    try session.process(requests: [request])

    for try await event in session.outputs {
        switch event {
        case .processingComplete:
            return
        case .requestError(_, let error):
            // Block: processError lands here when the photo set cannot make a model.
            throw error
        case .requestComplete(_, _):
            // Block: the USDZ is on disk. Do not wait for later progress events.
            return
        default:
            continue
        }
    }
}

// Block: the CLI is synchronous. The semaphore waits for the async session.
if #available(macOS 13.0, *) {
    let args = CommandLine.arguments
    guard args.count >= 3 else {
        fputs("Usage: scan-reconstruct <imageFolder> <output.usdz>\n", stderr)
        exit(1)
    }
    let input = URL(fileURLWithPath: args[1], isDirectory: true)
    let output = URL(fileURLWithPath: args[2])
    let sema = DispatchSemaphore(value: 0)
    var runError: Error?
    Task {
        do {
            try await run(input: input, output: output)
        } catch {
            runError = error
        }
        sema.signal()
    }
    sema.wait()
    if let runError {
        fputs("\(runError)\n", stderr)
        exit(2)
    }
    print(output.path)
} else {
    fputs("Requires macOS 13+\n", stderr)
    exit(3)
}
