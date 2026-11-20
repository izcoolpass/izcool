import type { Route } from "next";
import type { RegistrableKind } from "@/modules/membership";

/** Route base and pt-BR copy of the two registries a school keeps (Stitch 10 and 14). */
export const MEMBER_AREA: Record<RegistrableKind, { base: Route; title: string; singular: string; newLabel: string; search: string; detailHeader: string }> = {
  student: {
    base: "/escola/alunos" as Route,
    title: "Alunos",
    singular: "aluno",
    newLabel: "Cadastrar aluno",
    search: "Buscar por nome, código da carteirinha ou CPF completo",
    detailHeader: "Curso · turma",
  },
  employee: {
    base: "/escola/funcionarios" as Route,
    title: "Funcionários",
    singular: "funcionário",
    newLabel: "Cadastrar funcionário",
    search: "Buscar por nome, código da carteirinha ou CPF completo",
    detailHeader: "Cargo · setor",
  },
};
