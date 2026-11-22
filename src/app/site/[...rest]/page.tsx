import { notFound } from "next/navigation";

/** Every unknown address under /site (and every unknown path on the marketing address) lands on the site's own 404 page. */
export default function SiteUnknownPage(): never {
  notFound();
}
