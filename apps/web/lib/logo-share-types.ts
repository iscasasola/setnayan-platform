/** 📤 The "Your logo" sheet's shapes — shared by the server reader (`lib/logo-share.server.ts`) and the sheet. */

export type LogoShareChat = {
  threadId: string;
  name: string;
  initials: string;
  category: string | null;
  booked: boolean;
};
export type LogoShareManual = { id: string; name: string; initials: string; category: string | null };

export type LogoSheet = {
  status: 'ok';
  slug: string | null;
  names: string | null;
  dateLabel: string | null;
  /** The resolved, sanitised logo guests see, or null (no logo / switched to names / failed the safety gate). */
  mark: string | null;
  /** Can the mark be drawn as a still file? False = say so instead of offering a half logo. */
  fileable: boolean;
  /** `events.monogram_color` when it is a valid #rrggbb, else null (the "Event colour" choice is then not offered). */
  eventColour: string | null;
  /** The ink a part with no colour of its own is painted in — the hero's reception ink. */
  fallbackInk: string;
  /** A Maker change to the logo is waiting to be applied. */
  draftDiffers: boolean;
  chats: { status: 'ok'; rows: LogoShareChat[] } | { status: 'unreadable' };
  manual: { status: 'ok'; rows: LogoShareManual[] } | { status: 'unreadable' };
};
export type LogoSheetRead = LogoSheet | { status: 'unreadable' };

export type LogoSendResult =
  | { status: 'ok'; results: Array<{ threadId: string; ok: true } | { threadId: string; ok: false; reason: string }> }
  | { status: 'no_logo' }
  | { status: 'error'; message: string };
