"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function splitGuestName(value: string) {
  const [first = "", ...rest] = value.trim().split(/\s+/);
  return { first: first.slice(0, 80), last: rest.join(" ").slice(0, 80) };
}

export function GuestNameInput({ value, onChange, label = "Guest name", disabled = false }: {
  value: string; onChange: (value: string) => void; label?: string; disabled?: boolean;
}) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const id = useId();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const term = value.trim();
    setSuggestions([]); setActive(-1);
    if (!client || term.length < 2 || term.length > 80 || disabled) return;
    let current = true;
    const timer = window.setTimeout(() => {
      void client.rpc("suggest_guest_names", { p_query: term }).then(({ data, error }) => {
        if (current && !error) setSuggestions((data ?? []) as string[]);
      });
    }, 220);
    return () => { current = false; window.clearTimeout(timer); };
  }, [client, value, disabled]);

  const options = suggestions.filter(name => name.toLowerCase() !== value.trim().toLowerCase());
  const visible = open && options.length > 0;
  function choose(name: string) { onChange(name); setOpen(false); setActive(-1); }

  return <div className="guest-name-picker">
    <label className="field" htmlFor={id}><span>{label}</span>
      <input id={id} type="text" role="combobox" aria-autocomplete="list" aria-expanded={visible}
        aria-controls={id + "-options"} aria-activedescendant={visible && active >= 0 ? id + "-option-" + active : undefined}
        autoComplete="off" value={value} maxLength={160} disabled={disabled} required placeholder="Type a name to see suggestions"
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onChange={e => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onKeyDown={e => {
          if (e.key === "Escape") { setOpen(false); setActive(-1); }
          if (e.key === "ArrowDown" && options.length) { e.preventDefault(); setOpen(true); setActive(i => (i + 1) % options.length); }
          if (e.key === "ArrowUp" && options.length) { e.preventDefault(); setOpen(true); setActive(i => (i <= 0 ? options.length - 1 : i - 1)); }
          if (e.key === "Enter" && visible && active >= 0) { e.preventDefault(); choose(options[active]); }
        }}/>
    </label>
    {visible && <ul id={id + "-options"} role="listbox" className="guest-name-options">
      {options.map((name, index) => <li key={name} id={id + "-option-" + index} role="option" aria-selected={index === active}
        onMouseDown={e => e.preventDefault()} onClick={() => choose(name)}>{name}</li>)}
    </ul>}
    <small className="field-hint">Select a matching guest, or keep the name you typed if they aren’t listed.</small>
  </div>;
}
