-- ---------------------------------------------------------------------------------------------
-- izcool pass v3 · 0033 · Brazilian address and the account's own name
--
-- 1. A store address now carries what a Brazilian address has: número, complemento and bairro next
--    to the street (`address`, which becomes "rua ou avenida"), city, UF and CEP. The columns are
--    nullable so addresses saved before this migration keep working; the app asks for número and
--    bairro on every save from now on (zod), and an old row shows without them.
-- 2. A signed-in person may change their own display name on the account page (phone was already
--    allowed). Name stays a column grant on the self-update policy: nobody else's row, no other column.
-- ---------------------------------------------------------------------------------------------

alter table app.partner_locations
  add column if not exists street_number text check (street_number is null or length(street_number) between 1 and 10),
  add column if not exists complement    text check (complement is null or length(complement) between 1 and 60),
  add column if not exists neighborhood  text check (neighborhood is null or length(neighborhood) between 2 and 80);

-- Column grants add up: the owner's session may now write the three new columns too.
grant insert (street_number, complement, neighborhood), update (street_number, complement, neighborhood) on app.partner_locations to authenticated;

-- `accounts_update_self` (own row, active account) already guards the row; `full_name` keeps its 2–120 check.
grant update (full_name) on app.accounts to authenticated;
