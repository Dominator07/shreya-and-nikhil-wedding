import test from "node:test";
import assert from "node:assert/strict";
import { readGuestRoster } from "../lib/guest-roster-import.ts";

const csv = (text) => new File([text], "guests.csv", { type: "text/csv" });
test("reads hotel and villa allocations and preserves phone formatting", async () => {
  const rows = await readGuestRoster(csv('Guest Name,WhatsApp Number,Accommodation Type,Room Number\nAsha Shah,+919876543210,Main Hotel Premise,1601\nRavi Shah,,Sky Villa,'));
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].errors, []);
  assert.equal(rows[0].data.room_number, "1601");
  assert.equal(rows[1].data.property_type, "villa");
  assert.equal(rows[1].data.property_name, "Villa");
  assert.equal(rows[1].data.room_number, "Sky Villa");
});
test("flags duplicate names and incomplete allocations", async () => {
  const rows = await readGuestRoster(csv("Name,WhatsApp,Accommodation,Room\nAsha R Shah,,Hotel,\nAsha Shah,,Villa,"));
  assert.ok(rows[0].errors.includes("Duplicate name in file"));
  assert.ok(rows[0].errors.includes("Room number is missing"));
  assert.ok(rows[1].errors.includes("Enter the villa number"));
});
test("handles quoted CSV cells and single names", async () => {
  const rows = await readGuestRoster(csv('Name,WhatsApp,Accommodation,Room,Villa Name\r\n"Asha",,"Villa",,"Bellevue Villa"'));
  assert.equal(rows[0].data.first_name, "Asha");
  assert.equal(rows[0].data.last_name, "");
  assert.equal(rows[0].data.room_number, "Bellevue Villa");
  assert.deepEqual(rows[0].errors, []);
});
test("preserves RSVP addition IDs and villa names from a downloaded master", async () => {
  const rows = await readGuestRoster(csv("Guest Name,WhatsApp Number,Accommodation Type,Room Number,Villa Name,RSVP Member ID\nAsha Shah,'+919876543210,Main Hotel Premise,1601,,\nMira Shah,,Villa,,Sky Villa,12345678-1234-1234-1234-123456789abc"));
  assert.deepEqual(rows[0].errors, []);
  assert.equal(rows[0].data.whatsapp, "+919876543210");
  assert.equal(rows[1].data.member_id, "12345678-1234-1234-1234-123456789abc");
  assert.equal(rows[1].data.room_number, "Sky Villa");
  assert.deepEqual(rows[1].errors, []);
});
test("supports the three accommodation categories", async () => {
  const rows = await readGuestRoster(csv("Guest Name,WhatsApp Number,Accommodation Type,Room Number,Villa Number\nRohan Shah,,Villa,,303\nAsha Shah,,Sky Room,1601,\nMira Shah,,Condo Room,201,"));
  assert.deepEqual(rows.map((row) => row.errors), [[], [], []]);
  assert.deepEqual(rows.map((row) => [row.data.property_type, row.data.room_number]),
    [["villa", "303"], ["sky_room", "1601"], ["condo_room", "201"]]);
});
