Synthetic stand-in clip fixtures: a two-second 32×18 1 fps H.264 Baseline / AAC mono transport stream segment (`segment.bin`), three VOD playlists that repeat it to 30 s, 180 s and 24 minutes, and a 30-second direct MP4 (`clip30.mp4`). No provider content or credentials. The transport stream uses `.bin` on disk and playlists reference `segment.ts`, which the fixture backend serves as `video/mp2t`.

Regenerate in a temporary directory with FFmpeg 6.1.1:

```sh
ffmpeg -y -v error -f lavfi -i testsrc2=size=32x18:rate=1 -f lavfi -i sine=frequency=440:sample_rate=8000 -t 2 -c:v libx264 -threads 1 -preset ultrafast -profile:v baseline -pix_fmt yuv420p -g 2 -keyint_min 2 -sc_threshold 0 -b:v 4k -maxrate 6k -bufsize 12k -c:a aac -ac 1 -b:a 6k -f hls -hls_time 2 -hls_playlist_type vod -hls_segment_filename 'segment0.ts' index.m3u8
mv segment0.ts segment.bin

ffmpeg -y -v error -f lavfi -i testsrc2=size=32x18:rate=1 -f lavfi -i sine=frequency=440:sample_rate=8000 -t 30 -c:v libx264 -threads 1 -preset ultrafast -profile:v baseline -pix_fmt yuv420p -g 30 -keyint_min 30 -sc_threshold 0 -b:v 4k -maxrate 6k -bufsize 12k -c:a aac -ac 1 -b:a 6k -movflags +faststart clip30.mp4
```

Each playlist starts with `#EXTM3U`, `#EXT-X-VERSION:3`, `#EXT-X-TARGETDURATION:2`, `#EXT-X-MEDIA-SEQUENCE:0`, `#EXT-X-PLAYLIST-TYPE:VOD`, repeats `#EXTINF:2.000000,` followed by `segment.ts` 15 (clip30), 90 (episode180) or 720 (episode1440) times with `#EXT-X-DISCONTINUITY` between repeats, and ends with `#EXT-X-ENDLIST`.
