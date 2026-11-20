import { requireActor } from "@/modules/identity";
import { IMPORT_TEMPLATE, type RegistrableKind } from "@/modules/membership";

/** The CSV template, with a BOM so Excel pt-BR opens the accents right. */
export async function templateResponse(kind: RegistrableKind): Promise<Response> {
  await requireActor("escola");
  return new Response(`\uFEFF${IMPORT_TEMPLATE[kind]}\r\n`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="modelo-${kind === "student" ? "alunos" : "funcionarios"}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
