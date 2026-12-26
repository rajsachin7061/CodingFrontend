import { useEffect, useState } from "react";

// Save display preferences only. Draft content stays in the workspace writer.
export function useDisplaySetting(name, initial, min, max) {
  const key = "leaders:editor:" + name;
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored !== null && Number.isInteger(+stored) && +stored >= min && +stored <= max) return +stored;
    } catch { /* Storage can be disabled. */ }
    return initial;
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      try { localStorage.setItem(key, String(value)); } catch { /* Session only. */ }
    }, 150);
    return () => clearTimeout(timer);
  }, [key, value]);
  return [value, next => setValue(Math.min(max, Math.max(min, Math.round(next))))];
}

export default function WorkspaceSplit({ horizontal = false, label, value, min, max, reset, change }) {
  function move(event) {
    const handle = event.currentTarget;
    if (!handle.hasPointerCapture(event.pointerId)) return;
    const rect = handle.parentElement.getBoundingClientRect();
    change(100 * (horizontal ? (event.clientY - rect.top) / rect.height :
      (event.clientX - rect.left) / rect.width));
  }
  function adjust(event) {
    const decrease = horizontal ? "ArrowUp" : "ArrowLeft";
    const increase = horizontal ? "ArrowDown" : "ArrowRight";
    const keys = { [decrease]: value - 2, [increase]: value + 2, Home: min, End: max, Enter: reset };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    change(keys[event.key]);
  }
  return <div className="ws-split" role="separator" tabIndex={0}
    aria-label={label} aria-orientation={horizontal ? "horizontal" : "vertical"}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={value + "%"}
    title="Drag or use arrow keys to resize. Double-click or press Enter to reset."
    onPointerDown={event => {
      if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={move} onKeyDown={adjust} onDoubleClick={() => change(reset)} />;
}
