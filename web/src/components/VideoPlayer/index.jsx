import React, { useCallback, useEffect, useRef, useState } from 'react';
import useHls from './useHls.js';

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

function fmt(t) {
  if (!Number.isFinite(t)) return '0:00';
  const total = Math.max(0, Math.floor(t));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function pickThumb(thumbs, t, duration) {
  if (!thumbs?.length || !duration) return null;
  // thumbs are at 25/50/75% of duration. Pick the closest.
  const positions = [0.25, 0.5, 0.75].slice(0, thumbs.length).map((p) => p * duration);
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < thumbs.length; i += 1) {
    const d = Math.abs(positions[i] - t);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return thumbs[best];
}

export default function VideoPlayer({ src, poster, thumbnails, onProgressTick }) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const progressRef = useRef(null);

  const { levels, currentLevel, autoLevel, setLevel } = useHls(videoRef, src);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [rate, setRate] = useState(1);
  const [fs, setFs] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [hover, setHover] = useState(null); // { x, time }
  const [openMenu, setOpenMenu] = useState(null); // 'quality' | 'rate' | null

  // bind video events
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return undefined;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => {
      setCurrent(v.currentTime);
      onProgressTick?.({ currentTime: v.currentTime, duration: v.duration });
    };
    const onMeta = () => setDuration(v.duration || 0);
    const onVol = () => {
      setVolume(v.volume);
      setMuted(v.muted);
    };
    const onWait = () => setBuffering(true);
    const onCanPlay = () => setBuffering(false);
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('loadedmetadata', onMeta);
    v.addEventListener('volumechange', onVol);
    v.addEventListener('waiting', onWait);
    v.addEventListener('canplay', onCanPlay);
    v.addEventListener('playing', onCanPlay);
    return () => {
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('loadedmetadata', onMeta);
      v.removeEventListener('volumechange', onVol);
      v.removeEventListener('waiting', onWait);
      v.removeEventListener('canplay', onCanPlay);
      v.removeEventListener('playing', onCanPlay);
    };
  }, [onProgressTick]);

  // fullscreen change
  useEffect(() => {
    const onFs = () => setFs(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      const v = videoRef.current;
      if (!v) return;
      switch (e.key) {
        case ' ':
          e.preventDefault();
          v.paused ? v.play() : v.pause();
          break;
        case 'ArrowLeft':
          v.currentTime = Math.max(0, v.currentTime - 5);
          break;
        case 'ArrowRight':
          v.currentTime = Math.min(v.duration || 0, v.currentTime + 5);
          break;
        case 'ArrowUp':
          v.volume = Math.min(1, v.volume + 0.1);
          break;
        case 'ArrowDown':
          v.volume = Math.max(0, v.volume - 0.1);
          break;
        case 'm':
        case 'M':
          v.muted = !v.muted;
          break;
        case 'f':
        case 'F':
          toggleFullscreen();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    v.paused ? v.play() : v.pause();
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
  };

  const onVolumeInput = (e) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = Number(e.target.value);
    if (v.volume > 0) v.muted = false;
  };

  const seekFromEvent = useCallback(
    (clientX) => {
      const el = progressRef.current;
      const v = videoRef.current;
      if (!el || !v || !v.duration) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      v.currentTime = ratio * v.duration;
    },
    [],
  );

  const onProgressMove = (e) => {
    const el = progressRef.current;
    if (!el || !duration) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setHover({ x: e.clientX - rect.left, time: ratio * duration });
  };

  const onProgressLeave = () => setHover(null);
  const onProgressClick = (e) => seekFromEvent(e.clientX);

  function toggleFullscreen() {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }

  const setRateAndApply = (r) => {
    setRate(r);
    if (videoRef.current) videoRef.current.playbackRate = r;
    setOpenMenu(null);
  };

  const ratio = duration ? current / duration : 0;
  const hoverThumb = hover ? pickThumb(thumbnails, hover.time, duration) : null;

  return (
    <div
      ref={containerRef}
      className="relative bg-black w-full aspect-video select-none group"
      onDoubleClick={toggleFullscreen}
    >
      <video
        ref={videoRef}
        poster={poster}
        playsInline
        className="w-full h-full"
        onClick={togglePlay}
      />

      {buffering ? (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-12 h-12 border-4 border-white/40 border-t-white rounded-full animate-spin" />
        </div>
      ) : null}

      {!playing && !buffering ? (
        <button
          aria-label="Play"
          onClick={togglePlay}
          className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition"
        >
          <span className="w-20 h-20 rounded-full bg-white/90 text-black flex items-center justify-center text-3xl">
            ▶
          </span>
        </button>
      ) : null}

      {/* Controls */}
      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-12 pb-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        {/* Progress bar */}
        <div
          ref={progressRef}
          onMouseMove={onProgressMove}
          onMouseLeave={onProgressLeave}
          onClick={onProgressClick}
          className="relative h-2 bg-white/25 rounded cursor-pointer group/progress"
        >
          <div className="absolute inset-y-0 left-0 bg-accent rounded" style={{ width: `${ratio * 100}%` }} />
          <div
            className="absolute -top-1 w-4 h-4 bg-accent rounded-full -translate-x-1/2"
            style={{ left: `${ratio * 100}%` }}
          />
          {hover && hoverThumb ? (
            <div
              className="absolute bottom-6 -translate-x-1/2 pointer-events-none"
              style={{ left: hover.x }}
            >
              <img src={hoverThumb} alt="" className="w-40 h-24 object-cover rounded border border-white/30" />
              <div className="text-center text-xs mt-1">{fmt(hover.time)}</div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-3 mt-2 text-sm">
          <button onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'} className="w-8 h-8 grid place-items-center hover:bg-white/10 rounded">
            {playing ? '❚❚' : '▶'}
          </button>

          <button onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'} className="w-8 h-8 grid place-items-center hover:bg-white/10 rounded">
            {muted || volume === 0 ? '🔇' : volume > 0.5 ? '🔊' : '🔉'}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={muted ? 0 : volume}
            onChange={onVolumeInput}
            className="w-20"
            aria-label="Volume"
          />

          <span className="font-mono text-xs">
            {fmt(current)} / {fmt(duration)}
          </span>

          <div className="ml-auto flex items-center gap-2">
            <div className="relative">
              <button
                onClick={() => setOpenMenu(openMenu === 'rate' ? null : 'rate')}
                className="px-2 h-8 rounded hover:bg-white/10"
              >
                {rate}×
              </button>
              {openMenu === 'rate' ? (
                <div className="absolute bottom-9 right-0 bg-surface border border-border rounded text-xs py-1 min-w-[80px]">
                  {RATES.map((r) => (
                    <button
                      key={r}
                      onClick={() => setRateAndApply(r)}
                      className={
                        'block w-full text-left px-3 py-1 hover:bg-surface2 ' + (rate === r ? 'text-accent' : '')
                      }
                    >
                      {r}×
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {levels.length ? (
              <div className="relative">
                <button
                  onClick={() => setOpenMenu(openMenu === 'quality' ? null : 'quality')}
                  className="px-2 h-8 rounded hover:bg-white/10"
                >
                  {autoLevel ? 'Auto' : `${levels.find((l) => l.index === currentLevel)?.height || ''}p`}
                </button>
                {openMenu === 'quality' ? (
                  <div className="absolute bottom-9 right-0 bg-surface border border-border rounded text-xs py-1 min-w-[100px]">
                    <button
                      onClick={() => {
                        setLevel(-1);
                        setOpenMenu(null);
                      }}
                      className={'block w-full text-left px-3 py-1 hover:bg-surface2 ' + (autoLevel ? 'text-accent' : '')}
                    >
                      Auto
                    </button>
                    {levels.map((l) => (
                      <button
                        key={l.index}
                        onClick={() => {
                          setLevel(l.index);
                          setOpenMenu(null);
                        }}
                        className={
                          'block w-full text-left px-3 py-1 hover:bg-surface2 ' +
                          (!autoLevel && l.index === currentLevel ? 'text-accent' : '')
                        }
                      >
                        {l.height}p
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            <button onClick={toggleFullscreen} aria-label="Fullscreen" className="w-8 h-8 grid place-items-center hover:bg-white/10 rounded">
              {fs ? '🗗' : '⛶'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
