"use client";

import { useState } from "react";

/** Opens the phone's share sheet; where there is none, copies the link instead. */
export function ShareToday({ text }: { text: string }) {
  const [status, setStatus] = useState("");

  async function share() {
    const url = window.location.href;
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
        Tear off and share today
      </button>
      <p className="ui change" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
