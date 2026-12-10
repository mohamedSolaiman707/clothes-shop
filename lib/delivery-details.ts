// Saved-address phase: shared shape + validation for the customer's
// saved delivery details («بياناتي»). Used by the profile API (the real
// gate), the «بياناتي» form, and checkout prefill/save — one set of
// rules everywhere, mirroring checkout validation exactly.

import {
  normalizeEgyptianMobile,
  validateCheckoutCustomer,
} from "@/lib/checkout";
import { GOVERNORATES } from "@/lib/governorates";

export interface DeliveryDetails {
  name: string;
  phone: string;
  governorate: string;
  address: string;
}

export type DeliveryFieldErrors = Partial<
  Record<keyof DeliveryDetails, string>
>;

/** Trim + normalize a raw payload into the stored shape. */
export function normalizeDeliveryDetails(
  input: Partial<Record<keyof DeliveryDetails, unknown>>
): DeliveryDetails {
  return {
    name: typeof input.name === "string" ? input.name.trim() : "",
    phone:
      typeof input.phone === "string"
        ? normalizeEgyptianMobile(input.phone.trim())
        : "",
    governorate:
      typeof input.governorate === "string" ? input.governorate.trim() : "",
    address: typeof input.address === "string" ? input.address.trim() : "",
  };
}

/**
 * Same rules as checkout (Egyptian mobile 11 digits starting 01, name
 * 2-80 chars, address 5-300 chars) plus governorate membership in the
 * fixed 27-governorate list.
 */
export function validateDeliveryDetails(
  details: DeliveryDetails
): DeliveryFieldErrors {
  const checkoutErrors = validateCheckoutCustomer({
    customerName: details.name,
    customerPhone: details.phone,
    governorate: details.governorate,
    address: details.address,
  });

  const errors: DeliveryFieldErrors = {};
  if (checkoutErrors.customerName) errors.name = checkoutErrors.customerName;
  if (checkoutErrors.customerPhone)
    errors.phone = checkoutErrors.customerPhone;
  if (checkoutErrors.address) errors.address = checkoutErrors.address;

  if (!details.governorate) {
    errors.governorate = "اختر المحافظة.";
  } else if (!(GOVERNORATES as readonly string[]).includes(details.governorate)) {
    errors.governorate = "اختر محافظة من القائمة.";
  }

  return errors;
}

/** True when a stored/fetched value is a complete, valid details set. */
export function isValidDeliveryDetails(
  value: unknown
): value is DeliveryDetails {
  if (!value || typeof value !== "object") return false;
  const details = normalizeDeliveryDetails(
    value as Partial<Record<keyof DeliveryDetails, unknown>>
  );
  return Object.keys(validateDeliveryDetails(details)).length === 0;
}
