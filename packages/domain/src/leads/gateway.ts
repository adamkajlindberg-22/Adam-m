export type LeadKind = "access" | "valuation" | "viewing" | "question";

export interface Lead {
  kind: LeadKind;
  name: string;
  contact: string;
  message?: string;
  listingId?: string;
  viewingId?: string;
  /** Asked for separately and never required. */
  marketingConsent: boolean;
  /** The end of the link a client has passed on. */
  via?: string;
}

export type LeadResult = { status: "delivered" } | { status: "not-sent"; reason: "test-version" };

/** Where requests go. Stage 3 adds the real one; until then nothing leaves the browser. */
export interface LeadGateway {
  submit(lead: Lead): Promise<LeadResult>;
}

export const testLeadGateway: LeadGateway = {
  submit: async () => ({ status: "not-sent", reason: "test-version" }),
};

export type LeadErrors = Partial<Record<"name" | "contact", "missing" | "invalid">>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** One contact field takes either an email address or a phone number. */
export function validateLead(lead: Pick<Lead, "name" | "contact">): LeadErrors {
  const errors: LeadErrors = {};
  if (!lead.name.trim()) errors.name = "missing";
  const contact = lead.contact.trim();
  if (!contact) errors.contact = "missing";
  else {
    const digits = contact.replace(/[\s()-]/g, "");
    if (!EMAIL.test(contact) && !/^\+?\d{7,15}$/.test(digits)) errors.contact = "invalid";
  }
  return errors;
}
