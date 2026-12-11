# Local PostgreSQL for Edie chatt standalone (Step 2 test only)

The standalone server needs a real Postgres (Render's free
`edie-chatt-db` in production). For local testing on this Ubuntu VM:

## Install (once)

```bash
sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y postgresql postgresql-contrib
pg_lsclusters   # shows version/cluster, e.g. 16/main, port 5432
```

## Create the test database (once)

```bash
sudo -u postgres psql -c "CREATE USER edie WITH PASSWORD 'edie';"
sudo -u postgres psql -c "CREATE DATABASE edie_chatt_test OWNER edie;"
```

Test login: `psql "postgres://edie:edie@localhost:5432/edie_chatt_test" -c 'select 1'`

## Run the server against it

```bash
cd ~/workspace/edie-chatt-standalone
DATABASE_URL=postgres://edie:edie@localhost:5432/edie_chatt_test PORT=3000 bun run start
# first start applies drizzle-pg/0000_brown_shriek.sql (35 tables);
# later starts apply nothing (journal table __drizzle_migrations).
```

## Smoke test

```bash
DATABASE_URL=postgres://edie:edie@localhost:5432/edie_chatt_test bash scripts/smoke-test-pg.sh
```

## Reset the test database

```bash
sudo -u postgres psql -c "DROP DATABASE edie_chatt_test;"
sudo -u postgres psql -c "CREATE DATABASE edie_chatt_test OWNER edie;"
```

## Notes

- The password `edie` is a local throwaway test credential only — never
  use it anywhere else, and never put a real password in this repo.
- Render production will use its own `DATABASE_URL` from the
  `edie-chatt-db` service (see `render.yaml`); nothing here is
  production data — the live `app.db` backup is still pending (Step 0).
