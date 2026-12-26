import React, { useId, useRef, useEffect } from "react";

export default function Tabs({ label, items, selected, onSelect, children }) {
  const uid = useId();
  const bar = useRef(null);
  useEffect(() => {
    const parent = bar.current;
    const current = parent.children[selected];
    if (current)
      parent.scrollLeft =
        current.offsetLeft - (parent.clientWidth - current.clientWidth) / 2;
  }, [selected]);
  function navigate(e) {
    const target = {
      ArrowRight: (selected + 1) % items.length,
      ArrowLeft: (selected + items.length - 1) % items.length,
      Home: 0,
      End: items.length - 1,
    }[e.key];
    if (!Number.isInteger(target)) return;
    e.preventDefault();
    onSelect(target);
    bar.current.children[target].focus({ preventScroll: true });
  }
  return (
    <>
      <div
        ref={bar}
        className="scroll line-tabs"
        role="tablist"
        aria-label={label}
        onKeyDown={navigate}
      >
        {items.map((item, i) => (
          <button
            key={item.name}
            id={uid + "-tab-" + i}
            role="tab"
            aria-selected={i === selected}
            tabIndex={i === selected ? 0 : -1}
            aria-controls={uid + "-panel"}
            onClick={() => onSelect(i)}
          >
            {item.icon && <item.icon size={18} aria-hidden="true" />}
            {item.name}
            {item.count != null ? " (" + item.count + ")" : ""}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={uid + "-panel"}
        aria-labelledby={uid + "-tab-" + selected}
        tabIndex={0}
        className="stack profile-content"
      >
        {children}
      </div>
    </>
  );
}
