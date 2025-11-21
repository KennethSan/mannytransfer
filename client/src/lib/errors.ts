import { ApiError } from "./api";

export const extractApiErrorMessage = (error: ApiError, fallback: string): string => {
  const details = error.details;

  if (details && typeof details === "object") {
    const record = details as Record<string, unknown>;

    if (typeof record.message === "string" && record.message.trim().length > 0) {
      return record.message;
    }

    if (record.errors && typeof record.errors === "object") {
      const errorEntries = Object.values(record.errors as Record<string, unknown>);
      for (const entry of errorEntries) {
        if (Array.isArray(entry) && entry.length > 0 && typeof entry[0] === "string") {
          return entry[0];
        }
        if (typeof entry === "string" && entry.trim().length > 0) {
          return entry;
        }
      }
    }
  }

  if (typeof details === "string" && details.trim().length > 0) {
    return details;
  }

  if (error.message && error.message.trim().length > 0) {
    return error.message;
  }

  return fallback;
};
