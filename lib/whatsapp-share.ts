/** Opens WhatsApp's share picker with the text ready for the organiser to send. */
export function whatsappShareUrl(message: string) {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

// Open during the click, before awaiting Supabase, to avoid popup blockers.
export function prepareWhatsAppShare() {
  const tab = window.open("about:blank", "_blank");
  if (tab) tab.opener = null;
  return {
    open(message: string) { if (tab && !tab.closed) tab.location.href = whatsappShareUrl(message); },
    close() { if (tab && !tab.closed) tab.close(); },
  };
}
