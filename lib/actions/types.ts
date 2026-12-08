export type EntryActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
};
