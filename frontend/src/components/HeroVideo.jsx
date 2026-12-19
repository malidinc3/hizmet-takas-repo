import React, { useState } from "react";

export default function HeroVideo({ src }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <video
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
