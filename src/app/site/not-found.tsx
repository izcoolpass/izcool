import type { Metadata } from "next";
import { SiteNotFound } from "@/modules/site";

export const metadata: Metadata = { title: { absolute: "Página não encontrada | Izcool pass" }, robots: { index: false } };

export default SiteNotFound;
