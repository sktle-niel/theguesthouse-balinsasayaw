import assert from "node:assert/strict";
import test from "node:test";
import { addDays, fromISO, nightsBetween } from "../js/lib/dates.js";
import { isFree, isNightBooked } from "../js/lib/availability.js";

test("invalid calendar dates are rejected", () => {
  assert.equal(fromISO("2026-02-30"), null);
  assert.equal(fromISO("2026-13-01"), null);
});

test("checkout day is free and overlapping nights are booked", () => {
  const checkin = fromISO("2026-12-10");
  const checkout = addDays(checkin, 2);
  const bookings = [{ room: "Twin Room", from: checkin, to: checkout }];
  assert.equal(isNightBooked(bookings, "Twin Room", checkin), true);
  assert.equal(isNightBooked(bookings, "Twin Room", checkout), false);
  assert.equal(isFree(bookings, "Twin Room", checkout, addDays(checkout, 1)), true);
  assert.equal(isFree(bookings, "Twin Room", addDays(checkin, 1), addDays(checkout, 1)), false);
  assert.equal(isFree(bookings, "Queen Room", checkin, checkout), true);
  assert.equal(nightsBetween(checkin, checkout), 2);
});

test("property rooms stay separate and legacy Guesthouse bookings remain blocking", () => {
  const checkin = fromISO("2026-12-10"), checkout = addDays(checkin, 2);
  const legacy = [{ room: "Twin Room", from: checkin, to: checkout }];
  assert.equal(isFree(legacy, "guesthouse-standard", checkin, checkout), false);
  assert.equal(isFree(legacy, "kerusso-attic", checkin, checkout), true);
  const modern = [{ room: "kerusso-attic", from: checkin, to: checkout }];
  assert.equal(isFree(modern, "kerusso-attic", checkin, checkout), false);
  assert.equal(isFree(modern, "kerusso-cottage", checkin, checkout), true);
});
