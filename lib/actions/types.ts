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

