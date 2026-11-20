import { z } from "zod";
import { textParam, type SearchParams } from "@/shared/kernel/search-params";
import type { BenefitStatus, ReviewStatus } from "./types";

/** The filters on the store's offers page (GET params, applied on the server). Pure. */

export const OFFER_STATUS_FILTERS = ["ativas", "pausadas", "aguardando", "recusadas", "arquivadas"] as const;
export type OfferStatusFilter = (typeof OFFER_STATUS_FILTERS)[number];

export const OFFER_STATUS_FILTER_LABEL: Record<OfferStatusFilter, string> = {
  ativas: "Ativas",
  pausadas: "Pausadas",
  aguardando: "Aguardando aprovação",
  recusadas: "Recusadas",
  arquivadas: "Arquivadas",
};

export interface StoreOfferFilters {
  q: string;
  status: OfferStatusFilter | "";
  /** A partnership id, or "" for every school. */
  school: string;
}

export const NO_OFFER_FILTERS: StoreOfferFilters = { q: "", status: "", school: "" };

export interface FilterableOffer {
  title: string;
  partnershipId: string;
  status: BenefitStatus;
  approval: ReviewStatus;
}

const filtersSchema = z.object({
  q: textParam(80),
  status: z.preprocess((v) => (Array.isArray(v) ? v[0] : v), z.union([z.enum(OFFER_STATUS_FILTERS), z.literal("")])).catch(""),
  escola: textParam(64),
});

/** Reads the page's search params; anything unknown falls back to "no filter". */
export function parseStoreOfferFilters(params: SearchParams): StoreOfferFilters {
  const { q, status, escola } = filtersSchema.parse(params);
  return { q, status, school: escola };
}

export function hasOfferFilters(filters: StoreOfferFilters): boolean {
  return filters.q !== "" || filters.status !== "" || filters.school !== "";
}

const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function matchesStatus(offer: FilterableOffer, status: OfferStatusFilter): boolean {
  switch (status) {
    case "ativas": return offer.status === "active" && offer.approval === "approved";
    case "pausadas": return offer.status === "paused";
    case "aguardando": return offer.approval === "pending" && offer.status !== "archived";
    case "recusadas": return offer.approval === "rejected" && offer.status !== "archived";
    case "arquivadas": return offer.status === "archived";
  }
}

export function filterStoreBenefits<T extends FilterableOffer>(offers: readonly T[], filters: StoreOfferFilters): T[] {
  const needle = fold(filters.q);
  return offers.filter(
    (o) =>
      (filters.status === "" || matchesStatus(o, filters.status)) &&
      (filters.school === "" || o.partnershipId === filters.school) &&
      (needle === "" || fold(o.title).includes(needle)),
  );
}
