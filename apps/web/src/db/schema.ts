/**
 * Schema Drizzle de la tranche 001 : tables Better-Auth et limiteur (ERD, ADR-0001, ADR-0006).
 * Ecrit a la main d'apres l'ERD (E-17), jamais genere par `@better-auth/cli`.
 * Les cles d'objet (camelCase) sont celles que l'adaptateur Better-Auth lit ; les colonnes
 * SQL sont en snake_case (E-02). Toutes les contraintes passent par `pnpm db:generate` (E-16).
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { uuidv7 } from "../lib/uuidv7";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().$defaultFn(uuidv7),
    /** Exige par Better-Auth ; toujours '' (le PRD interdit tout nom, E-05). */
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    /** Nullable : declare optionnel par Better-Auth ; toujours NULL (CHECK, E-05). */
    image: text("image"),
    /** Declaration d'age (E-04) : champ additionnel Better-Auth, seule la valeur true est admise. */
    ageDeclared: boolean("age_declared").notNull(),
    /** Horodatage de la declaration, pose par la base, jamais saisi (CA-01.6, E-04). */
    ageDeclaredAt: timestamp("age_declared_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("users_email_key").on(t.email),
    check("users_email_lowercase", sql`${t.email} = lower(${t.email})`),
    check("users_email_length", sql`char_length(${t.email}) <= 254`),
    check("users_name_empty", sql`${t.name} = ''`),
    check("users_image_null", sql`${t.image} IS NULL`),
    check("users_age_declared_true", sql`${t.ageDeclared} = true`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().$defaultFn(uuidv7),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Nullable : exige par le schema Better-Auth ; jamais rempli (D-043, CHECK). */
    ipAddress: text("ip_address"),
    /** Nullable : exige par le schema Better-Auth ; jamais rempli (D-043, CHECK). */
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("sessions_token_key").on(t.token),
    index("sessions_user_id_idx").on(t.userId),
    check("sessions_ip_address_null", sql`${t.ipAddress} IS NULL`),
    check("sessions_user_agent_null", sql`${t.userAgent} IS NULL`),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().$defaultFn(uuidv7),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** text : pour un fournisseur tiers, ce serait son identifiant ; en V1, l'id utilisateur. */
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    /** Nullable dans le schema Better-Auth ; obligatoire pour 'credential' (CHECK). Hache scrypt. */
    password: text("password"),
    /** Champs OAuth exiges par le schema Better-Auth, toujours NULL en V1. */
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("accounts_provider_account_key").on(t.providerId, t.accountId),
    uniqueIndex("accounts_user_credential_key").on(t.userId).where(sql`${t.providerId} = 'credential'`),
    check("accounts_provider_credential", sql`${t.providerId} = 'credential'`),
    check("accounts_credential_password", sql`${t.providerId} <> 'credential' OR ${t.password} IS NOT NULL`),
  ],
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").primaryKey().$defaultFn(uuidv7),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    id: uuid("id").primaryKey().$defaultFn(uuidv7),
    /** Cle construite par Better-Auth : `<ip>|<chemin>` (donnee personnelle, purgee apres 24 h). */
    key: text("key").notNull(),
    count: integer("count").notNull(),
    /** Millisecondes depuis l'epoque, type impose par Better-Auth (E-14). */
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  },
  (t) => [uniqueIndex("rate_limits_key_key").on(t.key), check("rate_limits_count_non_negative", sql`${t.count} >= 0`)],
);

/** Cles attendues par l'adaptateur Better-Auth en `usePlural: true`. */
export const authSchema = { users, sessions, accounts, verifications, rateLimits };
