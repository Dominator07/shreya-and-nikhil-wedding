"use client";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Check, LoaderCircle } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { CHAT_NAME_KEY, readVerifiedGuest, VERIFIED_GUEST_KEY, type VerifiedGuest } from "@/lib/guest-session";
import { siteAsset } from "@/lib/site-path";

const RELATIONSHIP_KEY = "nikhil-shreya-chat-relationship";
const TEAM_KEY = "nikhil-shreya-chat-team";

export function GuestAccessGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isAdminPage = pathname?.startsWith("/admin") || pathname?.startsWith("/hotel") || pathname?.replace(/\/$/, "") === "/helper";
  const isPreArrivalPage = ["/check-in", "/documents", "/rsvp"].includes(pathname?.replace(/\/$/, "") ?? "");
  const [guest, setGuest] = useState<VerifiedGuest | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState("");
  const [transitionGuest, setTransitionGuest] = useState<VerifiedGuest | null>(null);
  const [transitionStage, setTransitionStage] = useState<"idle" | "validated" | "card-exit" | "photo-flight">("idle");
  const gateRef = useRef<HTMLElement>(null);
  const underlayRef = useRef<HTMLDivElement>(null);
  const filmFlightRef = useRef<HTMLDivElement>(null);
  const arrivalReturnPath = useRef<string | null>(null);

  useEffect(() => {
    if (transitionStage !== "validated") return;
    const timer = window.setTimeout(() => setTransitionStage("card-exit"), 1150);
    return () => window.clearTimeout(timer);
  }, [transitionStage]);

  useEffect(() => {
    if (transitionStage !== "card-exit") return;
    const timer = window.setTimeout(() => setTransitionStage("photo-flight"), 500);
    return () => window.clearTimeout(timer);
  }, [transitionStage]);

  useEffect(() => {
    if (transitionStage !== "photo-flight" || !transitionGuest) return;
    const underlay = underlayRef.current;
    const flight = filmFlightRef.current;
    const portrait = underlay?.querySelector<HTMLImageElement>("img.couple-photo");
    if (!underlay || !flight) {
      setGuest(transitionGuest);
      setTransitionGuest(null);
      setTransitionStage("idle");
      return;
    }
    if (!portrait) {
      if (pathname !== "/") router.replace("/");
      else {
        setGuest(transitionGuest);
        setTransitionGuest(null);
        setTransitionStage("idle");
      }
      return;
    }

    const initialRect = portrait.getBoundingClientRect();
    const desiredCenter = window.innerHeight * 0.54;
    if (initialRect.top + initialRect.height / 2 > window.innerHeight - 20 || initialRect.top < 20) {
      underlay.scrollTop = Math.max(0, underlay.scrollTop + initialRect.top + initialRect.height / 2 - desiredCenter);
    }
    const to = portrait.getBoundingClientRect();
    const scale = Math.max(window.innerWidth / to.width, window.innerHeight / to.height);
    const fromX = window.innerWidth / 2 - (to.left + to.width / 2);
    const fromY = window.innerHeight / 2 - (to.top + to.height / 2);
    flight.style.left = `${to.left}px`;
    flight.style.top = `${to.top}px`;
    flight.style.width = `${to.width}px`;
    flight.style.height = `${to.height}px`;
    flight.style.setProperty("--photo-from-x", `${fromX}px`);
    flight.style.setProperty("--photo-from-y", `${fromY}px`);
    flight.style.setProperty("--photo-from-scale", String(scale));
    flight.style.transform = `translate3d(${fromX}px, ${fromY}px, 0) scale(${scale})`;
    const scrollTop = underlay.scrollTop;
    const frame = requestAnimationFrame(() => {
      void flight.offsetWidth;
      flight.classList.add("is-moving");
      window.setTimeout(() => {
        setGuest(transitionGuest);
        setTransitionGuest(null);
        setTransitionStage("idle");
        if (arrivalReturnPath.current && pathname !== arrivalReturnPath.current) {
          router.replace(arrivalReturnPath.current);
          arrivalReturnPath.current = null;
        }
        requestAnimationFrame(() => window.scrollTo(0, scrollTop));
      }, 1600);
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, router, transitionGuest, transitionStage]);

  useEffect(() => {
    if (isAdminPage || isPreArrivalPage) {
      setChecking(false);
      return;
    }
    const savedGuest = readVerifiedGuest();
    if (savedGuest) {
      setGuest(savedGuest);
      setChecking(false);
      return;
    }
    setChecking(false);
  }, [isAdminPage, isPreArrivalPage]);

  async function checkInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const first = firstName.trim().replace(/\s+/g, " ");
    const last = lastName.trim().replace(/\s+/g, " ");
    if (/\s/.test(first) || /\s/.test(last)) {
      setStatus("Please enter only your first and last name, without a middle name.");
      return;
    }
    if (!first) {
      setFailed(true);
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setStatus("Invitation lookup is not connected yet. Please try again later.");
      return;
    }
    setSubmitting(true);
    setFailed(false);
    setStatus("");
    const { data, error } = await supabase.rpc("lookup_wedding_guest", {
      p_first_name: first,
      p_last_name: last,
    });
    setSubmitting(false);
    const match = !error && Array.isArray(data) ? data[0] as VerifiedGuest | undefined : undefined;
    if (!match) {
      setFailed(true);
      if (error) setStatus("We couldn’t check the guest list just now. Please try again.");
      return;
    }
    window.localStorage.setItem(VERIFIED_GUEST_KEY, JSON.stringify(match));
    window.localStorage.setItem(CHAT_NAME_KEY, match.display_name);
    window.localStorage.removeItem(RELATIONSHIP_KEY);
    window.localStorage.removeItem(TEAM_KEY);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setGuest(match);
      return;
    }
    const currentPath = pathname?.replace(/\/$/, "");
    arrivalReturnPath.current = currentPath && ["/check-in", "/documents", "/rsvp"].includes(currentPath) ? currentPath : null;
    setTransitionGuest(match);
    setTransitionStage("validated");
  }

  function switchGuest() {
    window.localStorage.removeItem(VERIFIED_GUEST_KEY);
    window.localStorage.removeItem(CHAT_NAME_KEY);
    window.localStorage.removeItem(RELATIONSHIP_KEY);
    window.localStorage.removeItem(TEAM_KEY);
    setGuest(null);
    setFirstName("");
    setLastName("");
    setFailed(false);
    setStatus("");
  }

  if (isAdminPage || isPreArrivalPage) return <>{children}</>;
  if (checking) return <main className="guest-gate-loading" role="status"><LoaderCircle className="spin" size={22}/> Checking your invitation…</main>;
  if (!guest) return <>
    {transitionGuest && <div ref={underlayRef} className={`guest-transition-underlay${transitionStage === "photo-flight" ? " is-revealing" : ""}`} aria-hidden="true" inert><div className="site-shell">{children}</div></div>}
    <main ref={gateRef} className={`guest-gate-wrap${transitionStage !== "idle" ? ` is-${transitionStage}` : ""}`} aria-busy={Boolean(submitting || transitionGuest)}>
    <div className="guest-gate-photo-backdrop" aria-hidden="true"><Image src={siteAsset("/images/couple-portrait.png")} alt="" fill priority sizes="100vw"/></div>
    <div className="guest-gate-photo-wash" aria-hidden="true"/>
    {transitionStage === "photo-flight" && <div ref={filmFlightRef} className="guest-gate-photo-flight" aria-hidden="true"><Image src={siteAsset("/images/couple-portrait.png")} alt="" fill sizes="100vw"/></div>}
    <section className={`guest-gate-card${transitionStage === "card-exit" || transitionStage === "photo-flight" ? " is-exiting" : ""}`} aria-labelledby="guest-gate-title">
      <svg className="gate-corner-flourish gate-corner-tl" viewBox="0 0 56 56" fill="none" aria-hidden="true"><path d="M2 25V2h23M2 15c7 0 13-6 13-13M2 9c4 0 7-3 7-7M15 15c0-6 4-10 10-10-1 6-5 10-10 10Z"/><path d="M20 20c4-1 7-4 8-8 4 4 4 8 0 12-3 0-6-1-8-4Z"/><circle cx="2" cy="2" r="1.5"/><circle cx="28" cy="2" r="1.5"/></svg>
      <svg className="gate-corner-flourish gate-corner-br" viewBox="0 0 56 56" fill="none" aria-hidden="true"><path d="M2 25V2h23M2 15c7 0 13-6 13-13M2 9c4 0 7-3 7-7M15 15c0-6 4-10 10-10-1 6-5 10-10 10Z"/><path d="M20 20c4-1 7-4 8-8 4 4 4 8 0 12-3 0-6-1-8-4Z"/><circle cx="2" cy="2" r="1.5"/><circle cx="28" cy="2" r="1.5"/></svg>
      <p className="eyebrow">Shreya & Nikhil · Nashik</p>
      <div className="guest-gate-animation" aria-hidden="true"><span className="gate-orbit gate-orbit-one"/><span className="gate-orbit gate-orbit-two"/><span className="gate-flower">✿</span><span className="gate-spark gate-spark-one">✧</span><span className="gate-spark gate-spark-two">✦</span></div>
      <p className="guest-gate-welcome">You’re in the right place</p>
      <h1 id="guest-gate-title">Your invitation<br/><em>awaits.</em></h1>
      <p className="guest-gate-intro">Enter your first and last name as they appear on your invitation. If your invitation has one name, leave the last name blank.</p>
      {transitionStage === "validated" && transitionGuest && <p className="guest-gate-confirmation" role="status"><Check size={17}/><span><strong>Invitation found for {transitionGuest.display_name}.</strong><small>Welcome in — your celebration is just ahead.</small></span></p>}
      <form className="guest-gate-form" onSubmit={checkInvitation}>
        <label>First name<input value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" required maxLength={80} /></label>
        <label>Last name<input value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" maxLength={80} /></label>
        {transitionStage === "idle" ? <button type="submit" disabled={submitting}>{submitting ? <>Checking <LoaderCircle className="spin" size={17}/></> : <>Find my invitation <ArrowRight size={16}/></>}</button> : <button className="guest-gate-approved-button" type="button" disabled><Check size={17}/> Invitation found</button>}
      </form>
      {failed && <div className="guest-lookup-error" role="alert"><p>Failed to look up guest. Please try again.</p><strong>Find My Invitation</strong><span>Can't find your name? Reach out to us and we'll help you out.</span></div>}
      {status && <p className="guest-gate-status" role="status">{status}</p>}
      <p className="guest-gate-footnote">Please leave out any middle names.</p>
    </section>
    </main>
  </>;

  return <>
    <div className="guest-session-strip"><span>Invitation verified for <strong>{guest.display_name}</strong></span><button type="button" onClick={switchGuest}>Switch guest</button></div>
    {children}
  </>;
}
