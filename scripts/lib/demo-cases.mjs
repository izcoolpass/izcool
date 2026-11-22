// The counter test cases of the demo (D122), shared byte for byte with the app (src/shared/domain/demo.ts,
// checked by tests/unit/harness/demo-login-parity.test.ts). The seed creates one card per case at
// "Escola Horizonte Centro", to be used at the store "Café Aroma".
export const DEMO_COUNTER_PIN = "4826";

export const DEMO_COUNTER_CASES = [
  { key: "aceitar", label: "Pode aceitar", cpf: "123.456.789-09", expected: "Pode aceitar" },
  { key: "cancelada", label: "Não aceitar (matrícula cancelada)", cpf: "987.654.321-00", expected: "Não aceitar" },
  { key: "vencida", label: "Cortesia (carteirinha vencida)", cpf: "111.444.777-35", expected: "Cortesia" },
  { key: "suspenso", label: "Cortesia (aluno suspenso)", cpf: "222.333.444-05", expected: "Cortesia" },
  { key: "limite", label: "Limite atingido hoje", cpf: "333.444.555-08", expected: "Limite atingido" },
  { key: "foto", label: "Foto pendente", cpf: "444.555.666-19", expected: "Foto pendente" },
  { key: "aniversario", label: "Aniversário", cpf: "555.666.777-20", expected: "Aniversário" },
  { key: "primeira", label: "Primeira visita", cpf: "666.777.888-30", expected: "Primeira visita" },
];
