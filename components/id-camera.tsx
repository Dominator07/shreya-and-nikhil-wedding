"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";

export function IdCamera({ onCapture, onClose }: { onCapture: (file: File) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    let cancelled = false;
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Unavailable");
        const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (cancelled) { media.getTracks().forEach(track => track.stop()); return; }
        stream.current = media;
        if (video.current) { video.current.srcObject = media; await video.current.play(); }
        setReady(true);
      } catch {
        if (!cancelled) setError("Camera unavailable. Allow camera access in your browser, or choose an existing file.");
      }
    }
    void start();
    return () => {
      cancelled = true;
      stream.current?.getTracks().forEach(track => track.stop());
      stream.current = null;
      element?.close();
    };
  }, []);

  function capture() {
    const source = video.current;
    if (!source?.videoWidth || !source.videoHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = source.videoWidth; canvas.height = source.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) { setError("Couldn’t capture the photo. Please try again."); return; }
    context.drawImage(source, 0, 0);
    canvas.toBlob(blob => {
      if (!blob) { setError("Couldn’t capture the photo. Please try again."); return; }
      onCapture(new File([blob], "id-photo.jpg", { type: "image/jpeg" }));
    }, "image/jpeg", 0.9);
  }

  return <dialog ref={dialog} className="id-camera-dialog" onCancel={onClose}>
    <div className="id-camera-heading"><h2>Take ID photo</h2><button type="button" onClick={onClose} aria-label="Close camera"><X size={20}/></button></div>
    <video ref={video} autoPlay playsInline muted hidden={Boolean(error)}/>
    {error ? <p role="alert">{error}</p> : !ready && <p role="status">Opening camera…</p>}
    <div className="hotel-roster-actions">
      <button type="button" disabled={!ready || Boolean(error)} onClick={capture}><Camera size={16}/> Capture photo</button>
      <button type="button" onClick={onClose}>Cancel</button>
    </div>
  </dialog>;
}
