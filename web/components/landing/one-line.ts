/** Keeps "9–15 Jan" and "19:00–22:00" on one line: browsers may break after the dash. */
export const oneLine = (text: string): string => text.replaceAll("–", "–\u2060");
