# Clipfit

Make a video the right shape and length for TikTok, Reels, Shorts, WhatsApp Status, X and more. It runs in the browser: the video is never uploaded.

There is no build step. To run it, serve this folder and open it:

```
python3 -m http.server 8000
```

Platform sizes and length limits are the `TARGETS` list at the top of `app.js`.

## Third-party code

- `vendor/mediabunny.js`: [Mediabunny](https://mediabunny.dev) 1.66.6, MPL-2.0
- `vendor/aac-encoder.js`: `@mediabunny/aac-encoder` 1.66.6, MPL-2.0, which contains a build of FFmpeg's AAC encoder, LGPL-2.1

Their licenses are in `vendor/licenses`.
