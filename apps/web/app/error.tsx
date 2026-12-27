"use client";
import { sv } from "@ljuset/i18n";
import { Message } from "@/views/Message";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Message title={sv.error.title} text={sv.error.text}>
      <button type="button" className="action" onClick={reset}>
        {sv.error.action}
      </button>
    </Message>
  );
}
