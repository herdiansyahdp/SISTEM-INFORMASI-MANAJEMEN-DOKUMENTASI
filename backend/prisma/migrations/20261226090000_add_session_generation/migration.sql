-- Add nullable session metadata without removing or modifying existing credentials.
ALTER TABLE `users`
    ADD COLUMN `session_version` VARCHAR(36) NULL,
    ADD COLUMN `session_keeper_jti` VARCHAR(36) NULL;
