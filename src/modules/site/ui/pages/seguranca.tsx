import { FileCheck, GraduationCap, IdCard, Image as ImageIcon, LockKeyhole, School, ShieldAlert, ShieldCheck, Smartphone, Store, type LucideIcon } from "lucide-react";
import { Cta } from "../cta";
import { SubHero } from "../hero";
import { Feature, Grid, IconChip, Num, Pill, Section, SectionHead } from "../parts";

const WHO: readonly [LucideIcon, string, string][] = [
  [GraduationCap, "O aluno", "Vê o próprio cartão, a própria foto e o próprio histórico de uso."],
  [Store, "A loja", "Na hora de conferir, vê foto, nome, escola, situação, código e data de nascimento. Nunca vê e-mail, telefone nem o CPF completo."],
  [School, "A escola", "Vê os dados dos alunos e funcionários da própria escola. A rede de escolas vê só contagens por unidade."],
];

const CARE: readonly [LucideIcon, string, string][] = [
  [ImageIcon, "A foto fica em área privada", "A foto não tem endereço público. O sistema confere o acesso a cada pedido. A imagem é recortada e regravada sem os metadados da câmera."],
  [IdCard, "O CPF não volta", "O atendente digita o CPF e o sistema responde sim ou não. O histórico da loja não mostra CPF."],
  [ShieldAlert, "Contra quem tenta varrer a base", "Há limite de consultas por atendente, bloqueio depois de consultas negativas seguidas e alerta para a escola e para o suporte."],
  [LockKeyhole, "Entrada protegida", "O login tem limite de tentativas por conta. No balcão, o turno com PIN acaba sozinho e o balcão trava depois de muitos PINs errados."],
  [Smartphone, "Carteirinha salva sem foto e sem CPF", "A cópia no celular só leva nome, escola, cor, código, validade e situação. É apagada ao sair e depois de 30 dias sem abrir o app com internet."],
  [FileCheck, "Aceite dos termos registrado", "Cada aceite fica registrado com a versão do texto. Se o texto muda, o aceite é pedido de novo."],
];

const RETENTION: readonly [string, string][] = [
  ["O vínculo termina", "O aluno se forma, cancela a matrícula ou sai da escola."],
  ["12 meses depois", "O cadastro, a foto e os códigos são apagados. A conta de acesso sem uso também."],
  ["O histórico fica", "Os usos nas lojas seguem como dado estatístico, sem ligação com a pessoa, por até 5 anos."],
];

export async function SecurityPage() {
  return (
    <>
      <SubHero
        active="/seguranca"
        kicker="segurança e privacidade"
        title={"Dados de alunos\ncom {cuidado}"}
        lead="Muitos alunos são menores de idade. O Izcool pass guarda só o que precisa e mostra cada dado só a quem precisa dele."
        actions={<Pill to="site:/contato" kind="mint">Falar sobre os seus dados</Pill>}
        className="md:min-h-150"
        arch={
          <div aria-hidden className="mt-1 flex size-75 flex-col items-center justify-center gap-3.5 rounded-full bg-white text-night">
            <IconChip icon={ShieldCheck} size={88} tone="mint" className="size-24" />
            <p className="font-display text-4xl leading-10 font-extrabold">LGPD</p>
          </div>
        }
      />
      <main id="conteudo">
        <Section tone="background" to="card" labelledBy="quem-ve">
          <SectionHead id="quem-ve" kicker="quem vê o quê" title={"Cada pessoa vê só o\nque {precisa}"} />
          <Grid cols={3}>
            {WHO.map(([icon, title, body]) => (
              <Feature key={title} icon={icon} title={title}>{body}</Feature>
            ))}
          </Grid>
        </Section>
        <Section tone="card" to="night" labelledBy="cuidados">
          <SectionHead id="cuidados" kicker="como protegemos" title="Seis cuidados do dia a dia" lead="Em linguagem simples, o que o sistema faz para proteger o aluno." />
          <Grid cols={3}>
            {CARE.map(([icon, title, body]) => (
              <Feature key={title} icon={icon} title={title} tone="background">{body}</Feature>
            ))}
          </Grid>
        </Section>
        <Section tone="night" to="background" labelledBy="retencao">
          <SectionHead id="retencao" on="dark" kicker="retenção de dados" title={"Os dados não ficam\npara {sempre}"} lead="A LGPD pede um prazo para guardar dado pessoal. Aqui, o prazo é este." />
          <Grid cols={3}>
            {RETENTION.map(([title, body], i) => (
              <Feature key={title} tone="dark" title={title} top={<Num n={i + 1} className="size-12 bg-mint text-night" />}>{body}</Feature>
            ))}
          </Grid>
        </Section>
        <Cta title={"Ficou com alguma\ndúvida sobre dados?"} lead="Escreva para a gente. A resposta vem pelo e-mail ou pelo WhatsApp que você deixar." primary={["Falar com a gente", "site:/contato"]} secondary={["Ver termos de uso", "app:/termos"]} />
      </main>
    </>
  );
}
