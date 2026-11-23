export { HomePage } from "./ui/pages/home";
export { SchoolsPage } from "./ui/pages/escolas";
export { StoresPage } from "./ui/pages/lojas";
export { StudentsPage } from "./ui/pages/alunos";
export { SecurityPage } from "./ui/pages/seguranca";
export { ContactPage } from "./ui/pages/contato";
export { SiteNotFound } from "./ui/pages/not-found";
export { SiteShell } from "./ui/shell";
export { pageMetadata, siteOrigin } from "./ui/metadata";
export { sendContact, type RawContact } from "./application/contact";
export { contactDeps } from "./infrastructure/wiring";
export { SITE_PAGES, absoluteUrl, type SitePage } from "./domain/links";

// D130: the editable content of the site
export {
  COPY_PAGES, DEFAULT_COPY, IMAGE_KEYS, IMAGE_META, PAGE_FIELDS, PAGE_TITLE, SITE_IMAGE_MAX_BYTES, fieldMeta, imageUrl, isImageKey, isSiteKey,
  type CopyPage, type FieldMeta, type ImageKey, type PageField, type SiteImage, type SiteKey, type StoredContent,
} from "./domain/content";
export { readSiteForAdmin, removeSiteImage, saveSiteContent, siteAssetFile, uploadSiteImage } from "./application/site-content";
export type { SiteActor, SiteDeps, SiteRow } from "./application/site-ports";
export { siteActor, siteDeps } from "./infrastructure/site-wiring";
export { SITE_SETTINGS_TAG } from "./infrastructure/site-reader";
export { hrefOf } from "./ui/links";
