# Clip4Social

Crop, trim, cut, change the speed of and color-adjust a video, add text, to fit TikTok, Reels, Shorts, WhatsApp Status, X and more, split it into parts, make several versions at once, or turn it into a GIF that fits a platform's size limit. It runs in the browser: the video is never uploaded.

There is no build step. To run it, serve this folder and open it:

```
python3 -m http.server 8000
```

Platform sizes and limits are the `VIDEO` and `GIF` lists at the top of `app.js`. Run the tests with `node --test`.

When a feature is added or changed, update `help.html` in the same commit.
When a file is added, list it in `sw.js` so the site still works offline.

## Third-party code

- `vendor/mediabunny.js`: [Mediabunny](https://mediabunny.dev) 1.66.6, MPL-2.0
- `vendor/aac-encoder.js`: `@mediabunny/aac-encoder` 1.66.6, MPL-2.0, which contains a build of FFmpeg's AAC encoder, LGPL-2.1

- `vendor/gifenc.js`: [gifenc](https://github.com/mattdesl/gifenc) 1.0.3, MIT

App logos in `index.html` are from [Simple Icons](https://simpleicons.org) 16.41.0. The logos are trademarks of their owners.

Their licenses are in `vendor/licenses`.
