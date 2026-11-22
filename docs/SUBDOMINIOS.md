# Endereços separados: app e admin (D119)

O super admin tem endereço próprio. No teste: `teste.izcool.com.br` (app) e `admin-teste.izcool.com.br` (admin). Em produção: `app.izcool.com.br` e `admin.izcool.com.br`. Sem `ADMIN_SITE_URL`, tudo segue num endereço só.

## 1. Teste (faça primeiro)

1. **Cloudflare (DNS de izcool.com.br):** crie dois registros CNAME, com a nuvem cinza (somente DNS, sem proxy):
   - `teste` aponta para `cname.vercel-dns.com`
   - `admin-teste` aponta para `cname.vercel-dns.com`
2. **Vercel, projeto izcool-teste, Settings, Domains:** adicione `teste.izcool.com.br` e `admin-teste.izcool.com.br`.
3. **Vercel, Settings, Environment Variables:**
   - `NEXT_PUBLIC_SITE_URL` = `https://teste.izcool.com.br`
   - `ADMIN_SITE_URL` = `https://admin-teste.izcool.com.br`
   - Depois faça um Redeploy (as variáveis só valem em um novo deploy).
4. **Supabase izcool-teste, Authentication, URL Configuration:**
   - Site URL: `https://teste.izcool.com.br`
   - Redirect URLs: `https://teste.izcool.com.br/**` e `https://admin-teste.izcool.com.br/**`
5. **Conferir:**
   - Abra `https://admin-teste.izcool.com.br`: deve ir para `/admin` e pedir login. Entre com o super admin: você cai em `/admin`.
   - Entre com uma conta que não é super admin no admin: você cai em "Acesso negado", com o botão "Sair".
   - Abra `https://teste.izcool.com.br/admin`: deve redirecionar para o endereço do admin.
   - Entre em `https://teste.izcool.com.br/login` e depois abra o admin: a sessão do app não abre o admin (pede login de novo).
   - No admin, `/escola` ou `/rede` respondem 404.
   - `izcool-teste-alpha.vercel.app` continua funcionando como endereço de pré-visualização: no teste, tudo abre nele como antes.

Observação: os links dos e-mails continuam indo para o app. Depois de criar a senha, o super admin entra pelo admin. Um super admin que entra pelo app é levado ao endereço do admin e precisa entrar de novo lá.

## 2. Produção (depois que o teste estiver aprovado)

1. **Cloudflare:** CNAME `admin` aponta para `cname.vercel-dns.com` (nuvem cinza). O `app` já existe.
2. **Vercel, projeto izcool:** Domains, adicione `admin.izcool.com.br`.
3. **Vercel, Environment Variables (Production):** `ADMIN_SITE_URL` = `https://admin.izcool.com.br`. Redeploy.
4. **Supabase de produção, URL Configuration:** adicione `https://admin.izcool.com.br/**` em Redirect URLs. Mantenha a Site URL no app.
5. Recomendado: ative o **Deployment Protection** da Vercel para as pré-visualizações do projeto de produção. Elas abrem como app, sem o admin, mas não precisam ser públicas.

Em produção, `ADMIN_SITE_URL` precisa ser https e ter hostname diferente de `NEXT_PUBLIC_SITE_URL`; senão o sistema não sobe.
