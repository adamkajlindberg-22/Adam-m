"use client";
import { useState } from "react";
import { applyCommand, OWN, readDraft, records, type Draft, type DraftErrors, type ListingOverride } from "@ljuset/domain";
import { useStudio } from "./context";

/** What is being done to one home. The editor and the workshops share it, so nothing is lost on the way between them. */
export function useDraft(id: string) {
  const { library, drafts, send } = useStudio();
  const record = records(library).find((r) => r.stored.listing.id === id);
  const own = !record || record.source === OWN;
  const listing = record?.stored.listing;
  const empty = (): Draft => ({ edit: record?.edit ?? { id }, text: {}, english: {} });
  const [draft, setDraft] = useState<Draft>(() => drafts.get(id) ?? empty());
  const [errors, setErrors] = useState<DraftErrors>({});
  const [dirty, setDirty] = useState(drafts.has(id));

  const change = (next: Draft) => {
    drafts.set(id, next);
    setDraft(next);
    setDirty(true);
    setErrors({});
  };
  const reset = () => {
    drafts.delete(id);
    setDraft(empty());
    setDirty(false);
    setErrors({});
  };
  /** Resolves to true when it is saved, and to the fields in the way when it could not be read. */
  async function save(): Promise<boolean | DraftErrors> {
    const { command, errors: found } = readDraft(library, id, listing, own, draft);
    setErrors(found);
    if (!command) return found;
    if (!(await send(command))) return false;
    drafts.delete(id);
    setDirty(false);
    setDraft({ edit: applyCommand(library, command, new Date().toISOString()).edits.find((e) => e.id === id)!, text: {}, english: {} });
    return true;
  }
  // An answer to a question is saved at once, so what stands in the form must follow.
  const [seen, setSeen] = useState(library);
  if (seen !== library) {
    setSeen(library);
    if (!dirty) setDraft(empty());
  }
  return { record, own, listing, draft, dirty, errors, change, onEdit: (edit: ListingOverride) => change({ ...draft, edit }), reset, save };
}
