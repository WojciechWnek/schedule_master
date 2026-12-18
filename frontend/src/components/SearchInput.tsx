import { useEffect, useRef, useState } from "react";
import { Input } from "./ui/input";

/** A list's search box. It is local state so typing is instant; `onChange` follows 250 ms after the last keystroke. */
export default function SearchInput({ label, placeholder, value, onChange }: {
  label: string; placeholder: string; value: string; onChange: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]); // back/forward, reset or a pasted URL
  // The timer must see the page as it is when it fires, not as it was at the keystroke.
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  useEffect(() => {
    if (text === latest.current.value) return;
    const t = setTimeout(() => latest.current.onChange(text), 250);
    return () => clearTimeout(t);
  }, [text]);

  return <Input type="search" className="max-w-[420px] min-w-0 flex-[1_1_320px]" aria-label={label} placeholder={placeholder} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />;
}
