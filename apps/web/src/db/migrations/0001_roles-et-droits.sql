-- Role applicatif `cryptocampus_app` et droits table par table (ERD « Roles Postgres », D-038).
-- Idempotent : les roles sont communs a tout le cluster (dev, test, CI) et a chaque branche Neon.
-- Aucun mot de passe ici : pose par l'humain (poste, Neon) ou par la CI (TEST_ROLE_PASSWORDS).
--
-- Compatibilite Neon : le role de migration n'y est pas superutilisateur, et Postgres refuse
-- alors toute clause SUPERUSER, REPLICATION ou BYPASSRLS dans ALTER ROLE, meme negative.
-- Ces trois attributs ne sont donc reimposes que s'ils sont faux : un role privilegie fait
-- echouer la migration (bruyamment, voulu) au lieu de passer en silence.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cryptocampus_app') THEN
    CREATE ROLE cryptocampus_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_roles
     WHERE rolname = 'cryptocampus_app' AND (rolsuper OR rolbypassrls OR rolreplication)
  ) THEN
    ALTER ROLE cryptocampus_app NOSUPERUSER NOBYPASSRLS NOREPLICATION;
  END IF;
END $$;
--> statement-breakpoint
ALTER ROLE cryptocampus_app LOGIN NOCREATEDB NOCREATEROLE;
--> statement-breakpoint
-- Aucune fonction creee par le role de migration n'est executable par PUBLIC (rules/drizzle-postgres.md, point 5).
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO cryptocampus_app;
--> statement-breakpoint
-- users, accounts : pas de DELETE avant la tranche de suppression de compte.
GRANT SELECT, INSERT, UPDATE ON TABLE public.users TO cryptocampus_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE public.accounts TO cryptocampus_app;
--> statement-breakpoint
-- sessions : deconnexion et purge (D-045) ; verifications : jetons a usage unique ;
-- rate_limits : compteurs du limiteur et purge a 24 h (D-045).
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.sessions TO cryptocampus_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.verifications TO cryptocampus_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rate_limits TO cryptocampus_app;
