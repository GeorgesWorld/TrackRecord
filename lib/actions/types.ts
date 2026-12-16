export type EntryActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

export type LoginActionState = {
  status: "idle" | "error";
  message?: string;
};

export type SettingsActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

export type AdminActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
  inviteLink?: string;
};

export type AccountActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

export type SetupActionState = {
  status: "idle" | "error";
  message?: string;
};

export type PasswordResetActionState = {
  status: "idle" | "sent" | "error";
  message?: string;
};

export type AlbumArtActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

export type AlternativeCover = {
  full: string;
  thumb: string;
};

export type AlternativeCoversResult =
  | { status: "ready"; covers: AlternativeCover[] }
  | { status: "empty"; message: string }
  | { status: "error"; message: string };

export type CustomAlbumActionState = {
  status: "idle" | "error";
  message?: string;
};

export type BackupActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

