import Link from "next/link";
import { sv } from "@ljuset/i18n";
import { routes } from "@/lib/routes";
import { Message } from "@/views/Message";

export default function NotFound() {
  return (
    <Message title={sv.notFound.title} text={sv.notFound.text}>
      <Link href={routes.homes} className="action">
        {sv.notFound.action}
      </Link>
    </Message>
  );
}
