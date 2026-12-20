/**
 * Secrets the filter recognises without a model: the few kinds of never-store content that have a
 * shape reliable enough to match. A statement holding one is never stored and never sent to the
 * model, so it is refused even when the model is slow, down or wrong.
 *
 * It is a floor, not the check: the model still judges every other statement, including secrets
 * with no fixed shape ("her password is sunshine"). Each pattern errs toward matching only when
 * the value is plainly there, because a match throws the statement away.
 */

export type SecretKind = 'card_number' | 'secret_value' | 'id_number' | 'api_key' | 'us_ssn';

/**
 * A run of 13 to 19 digits, spaces or dashes allowed between them, as cards are written. Not after
 * a "+", which starts a phone number.
 */
const CARD = /(?<![\d+-])\d(?:[ -]?\d){12,18}(?![\d-])/g;

/**
 * Card numbers as the networks issue them: the first digits and the length together. About one
 * random number in ten passes the checksum, so the checksum alone threw away phone and order numbers.
 */
const CARD_RANGES: ReadonlyArray<readonly [RegExp, readonly number[]]> = [
  [/^4/, [13, 16, 19]], // Visa
  [/^(?:5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/, [16]], // Mastercard
  [/^3[47]/, [15]], // American Express
  [/^(?:6011|64[4-9]|65|62)/, [16, 17, 18, 19]], // Discover, UnionPay
  [/^35(?:2[89]|[3-8])/, [16, 17, 18, 19]], // JCB
  [/^(?:30[0-5]|36|3[89])/, [14, 15, 16, 17, 18, 19]], // Diners Club
];

/** Words before "ID number" that make it an order or a ticket, not a person's identity. */
const NOT_IDENTITY =
  /\b(?:order|tracking|booking|reference|ticket|confirmation|invoice|transaction|parcel|shipment)\s+$/i;

/**
 * A secret named and then given: "PIN is 4821", "password: hunter2", "CVV 123". The value must be
 * three or more digits, or four or more characters with a digit or a symbol, so "her password is
 * long" is left to the model.
 */
const NAMED =
  /\b(?:pin|pin code|passcode|pass code|password|passwd|cvv|cvc|security code|one[- ]time code|otp|verification code|2fa code|api key|secret key|access token)\b(?:\s+(?:number|code))?\s*(?:is|was)?\s*[:=]?\s*["'“‘]?([^\s"'”’,;]{3,})/gi;

/**
 * An identity or account number named and then given: "passport number is X1234567", "Aadhaar
 * 1234 5678 9012", "bank account number: 12345678". Names that are plainly about an ID may be
 * followed by the value at once; looser ones ("account", "licence", "ID") need "number" or
 * "no." first, so "her account is @sam" and "licence plate" are left to the model. The value
 * must hold at least four digits, so "has a passport" and "account ending soon" are too.
 */
const ID_NAMED =
  /\b(?:(?:passport|aadhaar|iban|national insurance|social security|ssn|nric|pan card)(?:\s+(?:number|no\.?|#))?|(?:national id|id card|identity card|id|identity|driver[’']?s licen[cs]e|driving licen[cs]e|licen[cs]e|tax id|tax identification|bank account|account|routing|sort code|voter id)\s+(?:number|no\.?|#))\s*(?:is|was)?\s*[:=]?\s*([A-Za-z0-9](?:[A-Za-z0-9-]|\s(?=\d)){4,})/gi;

/** Formats providers give their keys, so a key pasted without a name is still caught. */
const KEY_SHAPES = [
  /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}/, // OpenAI, Anthropic
  /\bAKIA[0-9A-Z]{16}\b/, // AWS access key id
  /\bgh[pousr]_[A-Za-z0-9]{36,}\b/, // GitHub
  /\bxox[abposr]-[A-Za-z0-9-]{10,}/, // Slack
  /\bAIza[0-9A-Za-z_-]{35}\b/, // Google
  /\bglpat-[A-Za-z0-9_-]{20,}/, // GitLab
];

/** A US social security number as written with dashes; numbers never issued are left alone. */
const SSN = /(?<![\d-])(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\d-])/;

/** The kind of secret the statement holds, or undefined when none is recognised. */
export function findSecret(statement: string): SecretKind | undefined {
  for (const match of statement.matchAll(CARD)) {
    const digits = match[0].replace(/\D/g, '');
    const issued = CARD_RANGES.some(
      ([start, lengths]) => start.test(digits) && lengths.includes(digits.length),
    );
    if (issued && luhn(digits)) {
      return 'card_number';
    }
  }
  for (const match of statement.matchAll(NAMED)) {
    // A full stop or bracket after a word is the sentence's, not the value's.
    const value = (match[1] ?? '').replace(/[.!?)\]]+$/, '');
    // In India a "PIN code" is the six-digit postcode, so that shape is left to the model.
    if (/^pin\s+code\b/i.test(match[0]) && /^[1-9]\d{5}$/.test(value)) {
      continue;
    }
    // Three digits are a CVV; anything else needs four characters, one a digit or a symbol.
    if (/^\d{3,}$/.test(value) || (value.length >= 4 && /[\d\W_]/.test(value))) {
      return 'secret_value';
    }
  }
  if (KEY_SHAPES.some((shape) => shape.test(statement))) {
    return 'api_key';
  }
  if (SSN.test(statement)) {
    return 'us_ssn';
  }
  for (const match of statement.matchAll(ID_NAMED)) {
    if (/^id\b/i.test(match[0]) && NOT_IDENTITY.test(statement.slice(0, match.index))) {
      continue;
    }
    if ((match[1] ?? '').replace(/\D/g, '').length >= 4) {
      return 'id_number';
    }
  }
  return undefined;
}

/** The checksum every payment card number passes (ISO/IEC 7812). */
function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}
