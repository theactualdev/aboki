"use client";

import { useState } from "react";

/**
 * Shares a day's page through the phone's share sheet; where there is none, copies the link instead.
 * Save image downloads that day's card.
 */
export function ShareToday({ text, path, label, iso }: { text: string; path: string; label: string; iso: string }) {
  const [status, setStatus] = useState("");

  async function share() {
    const url = new URL(path, window.location.origin).href;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Aboki rate", text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setStatus("Link copied");
    } catch (e) {
      // Closing the share sheet is not an error worth showing.
      if (e instanceof DOMException && e.name === "AbortError") return;
      setStatus("Couldn’t share from this browser. Copy the address bar instead.");
    }
  }

  return (
    <div className="share">
      <button type="button" className="pill btn-ink" onClick={share}>
        {label}
      </button>
      <a className="pill btn-line" href={`/d/${iso}/card.png`} download={`aboki-rate-${iso}.png`}>
        Save image
      </a>
      <p className="ui change" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
