import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

export default function HeroVideo({ src }) {
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const video = useRef(null);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    function pauseIfReduced() {
      if (motion.matches) video.current?.pause();
    }
    motion.addEventListener("change", pauseIfReduced);
    return () => motion.removeEventListener("change", pauseIfReduced);
  }, []);
  if (failed) return null;
  return (
    <>
      <video
        ref={video}
        src={src}
        aria-hidden="true"
        autoPlay={!window.matchMedia("(prefers-reduced-motion: reduce)").matches}
        muted
        loop
        playsInline
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
      />
      <button
        type="button"
        className="icon hero-motion"
        aria-label={playing ? "Arka plan videosunu duraklat" : "Arka plan videosunu oynat"}
        onClick={() => {
          if (playing) video.current.pause();
          else video.current.play().catch(() => setFailed(true));
        }}
      >
        {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
      </button>
    </>
  );
}
