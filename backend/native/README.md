# Native CLIs (macOS)

```bash
swift build -c release
# .build/release/scan-reconstruct <imageFolder> <output.usdz>
# .build/release/tattoo-cutout   <input image> <output.png>
```

- **scan-reconstruct** — folder of JPEGs → one `.usdz` via `PhotogrammetrySession` (`.medium` detail). macOS 13+.
  Invoked by `backend/src/services/photogrammetryMac.ts`.
- **tattoo-cutout** — tattoo picture → cropped transparent PNG (max 1024 px). Uses Vision
  `VNGenerateForegroundInstanceMaskRequest` on macOS 14+, falling back to a border-colour key (good for flat art on
  plain paper); pictures that already have transparency are kept as-is. Prints `{"method","width","height"}`;
  errors prefixed `BAD_IMAGE:` mean the picture itself is unusable. Invoked by `backend/src/services/tattooCutoutMac.ts`.

Requires Xcode.
