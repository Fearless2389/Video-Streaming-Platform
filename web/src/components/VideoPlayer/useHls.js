import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';

// Wires an HLS.js instance to a <video> element. Returns levels and current level (-1 = auto).
export default function useHls(videoRef, src) {
  const hlsRef = useRef(null);
  const [levels, setLevels] = useState([]); // [{ height, bitrate, index }]
  const [currentLevel, setCurrentLevel] = useState(-1);
  const [autoLevel, setAutoLevel] = useState(true);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return undefined;

    let hls;
    if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hlsRef.current = hls;
      hls.attachMedia(video);
      hls.on(Hls.Events.MEDIA_ATTACHED, () => hls.loadSource(src));
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        const ls = hls.levels.map((l, i) => ({ index: i, height: l.height, bitrate: l.bitrate }));
        setLevels(ls.sort((a, b) => b.height - a.height));
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => setCurrentLevel(data.level));
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      // Native HLS (Safari, iOS).
      video.src = src;
    }

    return () => {
      if (hls) {
        hls.destroy();
        hlsRef.current = null;
      }
    };
  }, [videoRef, src]);

  function setLevel(idx) {
    if (!hlsRef.current) return;
    if (idx === -1) {
      hlsRef.current.currentLevel = -1;
      setAutoLevel(true);
    } else {
      hlsRef.current.currentLevel = idx;
      setAutoLevel(false);
    }
  }

  return { levels, currentLevel, autoLevel, setLevel };
}
