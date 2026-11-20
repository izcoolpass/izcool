import { boolean, char, integer, jsonb, numeric, smallint, text, time, timestamp, uuid } from "drizzle-orm/pg-core";
import {
  app, benefitAudience, benefitStatus, citext, createdAt, discountType, limitRule, limitScope, offerType, partnerStatus,
  partnershipStatus, reviewStatus, staffStatus, updatedAt,
} from "./common";

export const partnerCategories = app.table("partner_categories", {
  id: text().primaryKey(),
  name: text().notNull(),
  icon: text().notNull(),
  sortOrder: smallint().notNull().default(0),
});

export const partners = app.table("partners", {
  id: uuid().primaryKey().defaultRandom(),
  tradeName: text().notNull(),
  legalName: text(),
  cnpj: text(),
  categoryId: text().notNull(),
  description: text(),
  logoPath: text(),
  coverPath: text(),
  phone: text(),
  whatsapp: text(),
  instagram: text(),
  website: text(),
  avgTicket: numeric({ precision: 10, scale: 2 }),
  status: partnerStatus().notNull().default("pending"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export type OpeningHours = Partial<Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", Array<[string, string]>>>;

export const partnerLocations = app.table("partner_locations", {
  id: uuid().primaryKey().defaultRandom(),
  partnerId: uuid().notNull(),
  label: text().notNull(),
  address: text().notNull(),
  streetNumber: text(),
  complement: text(),
  neighborhood: text(),
  city: text().notNull(),
  state: char({ length: 2 }).notNull(),
  postalCode: text(),
  lat: numeric({ precision: 9, scale: 6 }),
  lng: numeric({ precision: 9, scale: 6 }),
  openingHours: jsonb().$type<OpeningHours>().notNull(),
  isPrimary: boolean().notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const partnerStaff = app.table("partner_staff", {
  id: uuid().primaryKey().defaultRandom(),
  partnerId: uuid().notNull(),
  locationId: uuid(),
  displayName: citext().notNull(),
  /** Never readable by a session (column grant); only the counter engine compares it. */
  pinDigest: text().notNull(),
  status: staffStatus().notNull().default("active"),
  failedAttempts: smallint().notNull().default(0),
  lockedUntil: timestamp({ withTimezone: true }),
  lastUsedAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const partnerships = app.table("partnerships", {
  id: uuid().primaryKey().defaultRandom(),
  schoolId: uuid().notNull(),
  partnerId: uuid().notNull(),
  status: partnershipStatus().notNull().default("pending"),
  invitedBy: uuid(),
  acceptedBy: uuid(),
  startedAt: timestamp({ withTimezone: true }),
  endedAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const benefits = app.table("benefits", {
  id: uuid().primaryKey().defaultRandom(),
  partnershipId: uuid().notNull(),
  schoolId: uuid().notNull(),
  partnerId: uuid().notNull(),
  title: text().notNull(),
  description: text(),
  terms: text(),
  offerType: offerType().notNull().default("permanente"),
  discountType: discountType().notNull(),
  discountValue: numeric({ precision: 10, scale: 2 }),
  audience: benefitAudience().notNull().default("todos"),
  limitRule: limitRule().notNull().default("per_day"),
  limitQty: smallint().notNull().default(1),
  limitScope: limitScope().notNull().default("member"),
  cooldownHours: integer(),
  validWeekdays: smallint().array().notNull(),
  validFromTime: time(),
  validToTime: time(),
  startsAt: timestamp({ withTimezone: true }),
  endsAt: timestamp({ withTimezone: true }),
  maxRedemptions: integer(),
  redemptionsCount: integer().notNull().default(0),
  approvalStatus: reviewStatus().notNull().default("pending"),
  status: benefitStatus().notNull().default("active"),
  createdBy: uuid(),
  reviewNote: text(),
  reviewedBy: uuid(),
  reviewedAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
