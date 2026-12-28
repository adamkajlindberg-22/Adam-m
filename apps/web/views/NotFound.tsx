"use client";
import Link from "next/link";
import { useWords } from "@/lib/words";
import { Message } from "@/views/Message";

export function NotFound() {
  const { say, routes } = useWords();
  return (
    <Message title={say.notFound.title} text={say.notFound.text}>
      <Link href={routes.homes} className="action">
        {say.notFound.action}
      </Link>
    </Message>
  );
}
