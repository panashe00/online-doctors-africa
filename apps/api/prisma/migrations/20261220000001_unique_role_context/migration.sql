-- PostgreSQL 16 treats a null entity as the same unscoped context.
CREATE UNIQUE INDEX "user_roles_context_key" ON "user_roles" ("userId", "role", "entityId") NULLS NOT DISTINCT;
