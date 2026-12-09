"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Instagram } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function StoryInstagramLinks() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    let active = true;
    const load = async () => {
      const { data, error } = await supabase.from("wedding_settings").select("bool_value")
        .eq("key", "story_instagram_links_visible").maybeSingle();
      if (active && !error) setVisible(data?.bool_value === true);
    };
    void load();
    const channel = supabase.channel("story-instagram-visibility")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "wedding_settings", filter: "key=eq.story_instagram_links_visible" }, () => void load())
      .subscribe();
    return () => { active = false; void supabase.removeChannel(channel); };
  }, []);

  if (!visible) return null;
  return <div className="story-instagram-links" aria-label="Follow Shreya and Nikhil">
    <span>A little more of us, if you’re curious</span>
    <a href="https://www.instagram.com/shreyajadhavv/" target="_blank" rel="noreferrer"><Instagram size={15}/> Shreya <small>@shreyajadhavv</small><ArrowUpRight size={13}/></a>
    <a href="https://www.instagram.com/nikhil_invsta/" target="_blank" rel="noreferrer"><Instagram size={15}/> Nikhil <small>@nikhil_invsta</small><ArrowUpRight size={13}/></a>
  </div>;
}
