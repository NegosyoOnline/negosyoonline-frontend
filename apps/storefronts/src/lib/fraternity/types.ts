/* The shapes of the fraternity API (API-CONTRACT.md, ClickUp z8uq9n1f6v). Server only. */
export type Me = {
  id: string; first_name: string; last_name: string; full_name: string; batch: number; role: string; status: string;
  city: string; profession: string; business: string; link: string;
  email: string; email_verified: boolean; mobile: string; mobile_verified: boolean;
  has_photo: boolean; share_contact: boolean; sms_opt_in: boolean; completion: number; pending_batch: number | null;
};
export type Card = {
  id: string; full_name: string; batch: number; city: string; profession: string; business: string; link: string;
  has_photo: boolean; email?: string; mobile?: string;
};
export type Announcement = { id: string; title: string; body: string; state: string; published_at: string | null; author_name: string };
export type EventItem = {
  id: string; title: string; description: string; starts_at: string; ends_at: string | null; location: string; state: string;
  my_answer: string | null; counts: { going: number; maybe: number; not_going: number };
};
export type HeritageItem = { id: string; kind: string; title: string; body: string; position: number; state: string; has_file: boolean; content_type: string; size: number };
export type Page<T> = { items: T[]; page: number; pages: number; total: number };
export type Campaign = { id: string; text: string; audience: string; batches: number[] | null; mode: string; state: string; counts: Record<string, number>; author_name: string; created_at: string };
