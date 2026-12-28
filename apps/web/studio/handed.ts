import type { Application, IntakeDraft, Person } from "@ljuset/domain";

/** What a new form starts from: a request, or a client's card. Emptied by the form that uses it. */
export const handed: { present?: { application?: Application; person?: Person }; invite?: Application } = {};

/** What Adam has written in a presentation and not saved. It stays while he looks at something else in the Studio. */
export const unsaved = new Map<string, IntakeDraft>();
