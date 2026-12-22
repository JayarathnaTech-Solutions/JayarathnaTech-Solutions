# Home hero media

Compressed copies of the owner's hero media (usage rights confirmed 2026-12-22). All images and
the video share one 16:9 framing, so any replacement must keep it or the layers stop lining up.

- **Images**: `doors`, `back`, `mid`, `front`, from 2688×1520 PNG masters, as WebP
  (quality 82) at 1280, 2000 and 2688 px wide. `sceneImageSize` in `src/lib/heroTimeline.ts`
  picks the size.
- **`rain.mp4`**: the rain loop, trimmed to 4.3 s because `HeroRain` never plays past about
  3.9 s. Its first frame matches `back`.

Video settings (H.264, no audio, playable while downloading):

```bash
ffmpeg -i rain-master.mp4 -t 4.3 -an -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -movflags +faststart rain.mp4
```

The rain needs the higher quality: past about `-crf 22` the encoder smooths the streaks away and only
moving clouds are left.
