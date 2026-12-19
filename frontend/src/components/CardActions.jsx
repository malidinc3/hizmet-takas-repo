import React, { useEffect, useRef, useState } from "react";
import { Ellipsis, Pencil, Trash2, Eye, EyeOff } from "lucide-react";

export default function CardActions({
  title,
  onEdit,
  onDelete,
  active,
  onToggle,
}) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!box.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);
  function choose(action) {
    trigger.current.focus({ preventScroll: true });
    setOpen(false);
    action?.();
  }
  return (
    <div
      className="work-actions"
      ref={box}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.preventDefault();
          choose();
        }
      }}
    >
      <button
        ref={trigger}
        className="icon"
        aria-label={title + " işlemleri"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Ellipsis />
      </button>
      {open && (
        <div className="work-options">
          <button className="link" onClick={() => choose(onEdit)}>
            <Pencil /> Düzenle
          </button>
          {onToggle && (
            <button className="link" onClick={() => choose(onToggle)}>
              {active ? <EyeOff /> : <Eye />}{" "}
              {active ? "Pasif yap" : "Aktif yap"}
            </button>
          )}
          <button className="link" onClick={() => choose(onDelete)}>
            <Trash2 /> Sil
          </button>
        </div>
      )}
    </div>
  );
}
