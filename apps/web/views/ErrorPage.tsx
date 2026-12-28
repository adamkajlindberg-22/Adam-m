"use client";
import { notFetched } from "@/lib/not-fetched";
import { useWords } from "@/lib/words";
import { Message } from "@/views/Message";

export function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const { say } = useWords();
  return (
    <Message title={say.error.title} text={say.error.text}>
      <button type="button" className="action" onClick={() => (notFetched(error) ? location.reload() : reset())}>
        {say.error.action}
      </button>
    </Message>
  );
}
