import type { PictureLabel } from "@ljuset/domain";

const SOURCE_TYPE = "http://cv.iptc.org/newscodes/digitalsourcetype/";
/** The words that say, in the file itself, how a picture came to be. Set by IPTC and read by search engines and social networks. */
export const digitalSource = (label: PictureLabel) => SOURCE_TYPE + (label.ai ? "compositeWithTrainedAlgorithmicMedia" : "humanEdits");

const safe = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export interface FileWords {
  label: PictureLabel;
  /** What the picture is of. */
  title?: string;
  /** The version it was made from, so that a picture that comes back is known again. */
  version: string;
}
/** The label as machines read it, in both languages. */
export function xmpOf({ label, title, version }: FileWords): string {
  const said = { sv: labelText(label, "sv"), en: labelText(label, "en") };
  const words = (l: "sv" | "en") => safe([title, said[l]].filter(Boolean).join(". "));
  return `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/" xmlns:ljuset="https://ljuset.invalid/1/" Iptc4xmpExt:DigitalSourceType="${digitalSource(label)}" photoshop:Instructions="${safe(said.sv)}" ljuset:Version="${safe(version)}"><dc:description><rdf:Alt><rdf:li xml:lang="x-default">${words("sv")}</rdf:li><rdf:li xml:lang="sv-SE">${words("sv")}</rdf:li><rdf:li xml:lang="en">${words("en")}</rdf:li></rdf:Alt></dc:description></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
}

export const labelText = (label: PictureLabel, locale: "sv" | "en") => `${locale === "sv" ? (label.ai ? "Ändrad med AI" : "Digitalt ändrad") : label.ai ? "Altered with AI" : "Digitally altered"}: ${label[locale]}`;

/** Puts the words into a JPEG that a browser has made. The server's own writer does it by itself. */
export function xmpInJpeg(jpeg: Uint8Array, xmp: string): Uint8Array {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error("Not a JPEG");
  const body = new TextEncoder().encode(`http://ns.adobe.com/xap/1.0/\0${xmp}`);
  const length = body.length + 2;
  if (length > 0xffff) throw new Error("Too many words for one block");
  const out = new Uint8Array(jpeg.length + length + 2);
  out.set([0xff, 0xd8, 0xff, 0xe1, length >> 8, length & 0xff]);
  out.set(body, 6);
  out.set(jpeg.subarray(2), 6 + body.length);
  return out;
}

const both = (a: Uint8Array, b: Uint8Array) => {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
};

export interface Declared {
  /** The file says that a model has made it or part of it. */
  ai: boolean;
  /** It is one of the portal's own altered pictures on its way back in. */
  version?: string;
}
/**
 * What a file says about itself. A picture that says it has been altered is labelled from the start, so a label does not
 * disappear by taking the picture out and putting it in again.
 */
export function declaredIn(bytes: Uint8Array): Declared | undefined {
  const text = new TextDecoder("latin1").decode(bytes.length > 3e6 ? both(bytes.subarray(0, 2e6), bytes.subarray(bytes.length - 1e6)) : bytes);
  const version = /ljuset:Version(?:="|>)(V-[\w-]{1,78})/.exec(text)?.[1];
  const ai = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|digitalsourcetype\/(?:compositeSynthetic|algorithmicMedia)/i.test(text);
  return ai || version ? { ai, ...(version ? { version } : {}) } : undefined;
}
