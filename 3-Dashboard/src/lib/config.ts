// Pas hier de naam en de standaardinstellingen aan. Alles is bedoeld om zonder programmeerwerk te wijzigen.
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "DALFON Trading";
export const APP_TAGLINE = "Je trades, je regels, live.";
export const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || "USD";
export const LOCALE = process.env.NEXT_PUBLIC_LOCALE || "nl-BE";
// Maximaal aantal trades per dag volgens jouw regels (alleen voor de teller op het dashboard).
export const MAX_TRADES_PER_DAY = Number(process.env.NEXT_PUBLIC_MAX_TRADES_PER_DAY || 3);
export const MAX_DAILY_LOSS_USD = Number(process.env.NEXT_PUBLIC_MAX_DAILY_LOSS || 700);
// Naam waarmee Jarvis je begroet.
export const USER_NAME = process.env.NEXT_PUBLIC_USER_NAME || "";
export const ASSISTANT_NAME = process.env.NEXT_PUBLIC_ASSISTANT_NAME || "Jarvis";

// Lettertype voor tekeningen (kaartjes en schermen in het gebouw). Zelfde als --kop en --sans in globals.css.
export const LETTER = '"Red Hat Display Variable", system-ui, sans-serif';
export const LETTER_KOP = LETTER;
