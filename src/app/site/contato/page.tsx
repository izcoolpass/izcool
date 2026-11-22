import { ContactPage, pageMetadata } from "@/modules/site";
import { contactAction } from "./actions";

export const generateMetadata = () => pageMetadata("/contato");

export default function Page() {
  return <ContactPage action={contactAction} />;
}
