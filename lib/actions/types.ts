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

export type BackupActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

