import React, { useEffect, useRef, useState } from "react";

export default function HeroVideo({ src }) {
  const [failed, setFailed] = useState(false);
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
    <video
      ref={video}
      src={src}
      aria-hidden="true"
      autoPlay={!window.matchMedia("(prefers-reduced-motion: reduce)").matches}
      muted
      loop
      playsInline
      onError={() => setFailed(true)}
    />
  );
}
