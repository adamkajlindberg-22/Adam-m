import { notFound } from "next/navigation";

/** Any other address gets the designed page for missing doors, in the right language. */
export default function Missing() {
  notFound();
}
