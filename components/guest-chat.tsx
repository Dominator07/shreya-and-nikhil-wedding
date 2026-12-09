"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUpRight, LoaderCircle, MessageCircle, Search, Send, Users } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { readVerifiedGuest } from "@/lib/guest-session";

const NAME_KEY = "nikhil-shreya-chat-display-name";
const RELATIONSHIP_KEY = "nikhil-shreya-chat-relationship";
const TEAM_KEY = "nikhil-shreya-chat-team";
const EVENTS = [
  "All celebrations",
  "Haldi",
  "Sangeet",
  "Wedding ceremony, lunch & reception",
  "Celebratory Dinner",
] as const;

type EventName = typeof EVENTS[number];
type MessageKind = "chat" | "looking_for" | "pledge";
type Team = "Team Bride" | "Team Groom";
type ChatMessage = {
  id: string;
  display_name: string;
  relationship: string;
  message: string;
  message_kind: MessageKind;
  event_name: EventName;
  created_at: string;
};

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const unique = new Map(current.map((message) => [message.id, message]));
  incoming.forEach((message) => unique.set(message.id, message));
  return [...unique.values()]
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .slice(-100);
}

function timeLabel(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function GuestChat() {
  const [displayName, setDisplayName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [relationshipDraft, setRelationshipDraft] = useState("");
  const [team, setTeam] = useState<Team>("Team Bride");
  const [nameReady, setNameReady] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [messageKind, setMessageKind] = useState<MessageKind>("chat");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const [status, setStatus] = useState("");
  const transcriptRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const savedName = readVerifiedGuest()?.display_name ?? "";
    const savedRelationship = window.localStorage.getItem(RELATIONSHIP_KEY) ?? "";
    const savedTeam = window.localStorage.getItem(TEAM_KEY);
    const legacyTeam = savedRelationship === "Team Bride" || savedRelationship === "Team Groom" ? savedRelationship : "";
    setDisplayName(savedName);
    setTeam((savedTeam || legacyTeam || "Team Bride") as Team);
    const savedDescription = savedRelationship.includes(" · ") ? savedRelationship.split(" · ").slice(1).join(" · ") : legacyTeam ? "" : savedRelationship;
    setRelationshipDraft(savedDescription);
    setRelationship(savedRelationship);
    if (savedName && !savedRelationship && !savedTeam) setEditingName(true);
    setNameReady(true);
  }, []);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setLoading(false);
      setStatus("Guest chat is unavailable just now. Please try again shortly.");
      return;
    }

    let active = true;
    const loadMessages = async () => {
      const { data, error } = await supabase
        .from("chat_messages")
        .select("id, display_name, relationship, message, message_kind, event_name, created_at")
        .order("created_at", { ascending: false })
        .limit(100);

      if (!active) return;
      if (error) {
        setStatus("The guest chat is being connected. Please try again in a little while.");
        setLoading(false);
        return;
      }
      setMessages((current) => mergeMessages(current, (data ?? []).reverse() as ChatMessage[]));
      setLoading(false);
    };

    void loadMessages();
    const channel = supabase
      .channel("wedding-guest-chat")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (payload) => {
        const newMessage = payload.new as ChatMessage;
        if (active) setMessages((current) => mergeMessages(current, [newMessage]));
      })
      .subscribe((state) => {
        if (active) setConnected(state === "SUBSCRIBED");
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!loading && transcriptRef.current) {
      transcriptRef.current.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [loading, messages.length]);

  const visibleMessages = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return messages.filter((message) => {
      const matchesQuery = !needle || `${message.display_name} ${message.relationship} ${message.message} ${message.event_name}`.toLocaleLowerCase().includes(needle);
      return matchesQuery;
    });
  }, [messages, query]);

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedName = readVerifiedGuest()?.display_name ?? "";
    if (!cleanedName) {
      setStatus("Please verify your invitation before joining the chat.");
      return;
    }
    const cleanedDescription = relationshipDraft.trim().replace(/\s+/g, " ");
    if (cleanedDescription.length > 100) {
      setStatus("Keep your connection description under 100 characters.");
      return;
    }
    const cleanedRelationship = cleanedDescription ? `${team} · ${cleanedDescription}` : team;
    window.localStorage.setItem(NAME_KEY, cleanedName);
    window.localStorage.setItem(RELATIONSHIP_KEY, cleanedRelationship);
    window.localStorage.setItem(TEAM_KEY, team);
    setDisplayName(cleanedName);
    setRelationship(cleanedRelationship);
    setEditingName(false);
    setStatus("");
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedMessage = draft.trim();
    if (!displayName) {
      setStatus("Please verify your invitation before sending a message.");
      return;
    }
    if (cleanedMessage.length < 2 || cleanedMessage.length > 1000) {
      setStatus("Messages can be between 2 and 1,000 characters.");
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setStatus("The guest chat is being connected. Your message has not been sent.");
      return;
    }

    setSending(true);
    setStatus("");
    const { data, error } = await supabase
      .from("chat_messages")
      .insert({
        display_name: displayName,
        relationship,
        message: cleanedMessage,
        message_kind: messageKind,
        event_name: "All celebrations",
      })
      .select("id, display_name, relationship, message, message_kind, event_name, created_at")
      .single();
    setSending(false);

    if (error) {
      setStatus("We couldn’t send that just now. Please try again in a moment.");
      return;
    }
    setMessages((current) => mergeMessages(current, [data as ChatMessage]));
    setDraft("");
    setCooldown(true);
    window.setTimeout(() => setCooldown(false), 2500);
  }

  function startPledge(prompt: string) {
    setMessageKind("pledge");
    setDraft(prompt);
    if (displayName && !editingName) {
      document.getElementById("chat-message-draft")?.scrollIntoView({ behavior: "smooth", block: "center" });
      window.setTimeout(() => composerRef.current?.focus(), 250);
    } else {
      document.querySelector(".chat-name-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  if (!nameReady) return <div className="guest-chat-loading" role="status">Getting the guest chat ready…</div>;

  return <section className="guest-chat" aria-label="Wedding guest chat">
    <section className="pledge-board" aria-labelledby="pledge-board-title">
      <div className="pledge-board-heading"><p className="eyebrow">A promise before the big day</p><h2 id="pledge-board-title">What will you bring<br/><em>to the celebrations?</em></h2><p>Leave the couple a little promise for the week ahead. Make it heartfelt, make it funny, or make it your own.</p></div>
      <div className="pledge-prompts">
        {[
          "I pledge to fit into that dress I grew out of, just in time to wear it at the Sangeet.",
          "I pledge to be first on the dance floor and last to leave it.",
          "I pledge to cheer for both sides equally—even during the dance-off.",
          "I pledge to make one new friend before the first celebration is over.",
          "I pledge to give the happy couple ₹1 lakh as a wedding gift (in spirit, of course!).",
          "I pledge to out-push-up anyone else who dares enter the competition.",
        ].map((prompt) => <button type="button" key={prompt} onClick={() => startPledge(prompt)}><span>✳</span>{prompt}<small>Add this pledge</small></button>)}
      </div>
      <p className="pledge-instruction">Tap a promise to make it yours, or write a completely new one in the guest chat below.</p>
    </section>
    <header className="guest-chat-header">
      <div><p className="eyebrow"><span className={connected ? "chat-status-dot connected" : "chat-status-dot"}/>{connected ? "Live with the guests" : "Guest chat"}</p><h2>Find your people.</h2><p>Say hello, find familiar faces, or get a plan started. Share a time and place for dance practice, a quick meet-up, or an after-party.</p></div>
      <div className="chat-people-count"><Users size={18}/><span>{messages.length} recent messages</span></div>
    </header>

    {!displayName || editingName ? <form className="chat-name-form" onSubmit={saveName}>
      <p className="chat-verified-name">Posting as <strong>{displayName || "your verified invitation name"}</strong></p>
      <label htmlFor="chat-team">Your team<select id="chat-team" value={team} onChange={(event) => setTeam(event.target.value as Team)}><option>Team Bride</option><option>Team Groom</option></select></label>
      <label htmlFor="chat-relationship-custom">Your connection <small>Optional — describe your connection in your own words.</small><input id="chat-relationship-custom" value={relationshipDraft} onChange={(event) => setRelationshipDraft(event.target.value)} maxLength={100} placeholder="e.g. The cousin with the best stories"/></label>
      <button type="submit">{displayName ? "Save details" : "Join the chat"}<ArrowUpRight size={16}/></button>
    </form> : <div className="chat-identity"><span>Chatting as <strong>{displayName}</strong><small>{relationship} · Invitation name saved on this device</small></span><button type="button" onClick={() => { setRelationshipDraft(relationship.includes(" · ") ? relationship.split(" · ").slice(1).join(" · ") : relationship === "Team Bride" || relationship === "Team Groom" ? "" : relationship); setTeam((window.localStorage.getItem(TEAM_KEY) || (relationship.startsWith("Team Groom") ? "Team Groom" : "Team Bride")) as Team); setEditingName(true); }}>Edit chat details</button></div>}

    <div className="chat-tools">
      <label className="chat-search"><Search size={17}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a guest or search messages" aria-label="Search guests and messages"/></label>
    </div>

    <div className="chat-transcript" ref={transcriptRef} role="log" aria-label="Recent guest messages" aria-live="polite" aria-relevant="additions text">
      {loading && <div className="chat-empty"><LoaderCircle size={20} className="spin"/> Loading messages…</div>}
      {!loading && messages.length === 0 && <div className="chat-empty"><MessageCircle size={22}/><strong>Start a conversation.</strong><span>Looking for a practice partner, a familiar face, or company after the celebrations? Say hello and make a plan.</span></div>}
      {!loading && messages.length > 0 && visibleMessages.length === 0 && <div className="chat-empty"><Search size={21}/><span>No messages match that search. Try another name or phrase.</span></div>}
      {visibleMessages.map((message) => <article className={`chat-message ${message.message_kind === "looking_for" ? "looking-for" : ""} ${message.message_kind === "pledge" ? "pledge-message" : ""}`} key={message.id}>
        <div className="chat-message-top"><strong>{message.display_name}</strong><time dateTime={message.created_at}>{timeLabel(message.created_at)}</time></div>
        <p className="chat-message-relationship">{message.relationship}</p>
        {(message.message_kind !== "chat" || message.event_name !== "All celebrations") && <div className="chat-message-meta">{message.message_kind !== "chat" && <span>{message.message_kind === "looking_for" ? "Looking for" : "Pledge"}</span>}{message.event_name !== "All celebrations" && <span>{message.event_name}</span>}</div>}
        <p>{message.message}</p>
      </article>)}
    </div>

    {displayName && !editingName && <form className="chat-composer" onSubmit={sendMessage}>
      <label className="chat-message-input"><span className="sr-only">Write a {messageKind === "pledge" ? "pledge" : "message"}</span><textarea id="chat-message-draft" ref={composerRef} value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1000} rows={3} placeholder={messageKind === "pledge" ? "Write your promise for Shreya and Nikhil…" : "Say hello, find your people, or share a plan…"} required/></label>
      <div className="chat-send-row"><span>Messages are visible to anyone with this link.</span><button type="submit" disabled={sending || cooldown || !connected}>{sending ? <>Sending <LoaderCircle size={17} className="spin"/></> : cooldown ? <>Sent <ArrowDown size={17}/></> : <>Send message <Send size={16}/></>}</button></div>
    </form>}

    {status && <p className="chat-form-status" role="status">{status}</p>}
    <p className="chat-safety-note"><ArrowUpRight size={15}/> Keep it kind and useful—this is a space for guest introductions, practice plans, meet-ups and after-party ideas.</p>
  </section>;
}
