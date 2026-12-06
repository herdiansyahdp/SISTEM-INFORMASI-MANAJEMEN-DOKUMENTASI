/*
  Warnings:

  - A unique constraint covering the columns `[member_id]` on the table `users` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE `users` ADD COLUMN `is_active` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `member_id` INTEGER NULL,
    ADD COLUMN `must_change_password` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `role` ENUM('ADMIN', 'ANGGOTA') NOT NULL DEFAULT 'ANGGOTA';

    -- Preserve the existing administrator account.
    UPDATE `users`
    SET `role` = 'ADMIN'
    WHERE `id` = 1;

-- CreateIndex
CREATE UNIQUE INDEX `users_member_id_key` ON `users`(`member_id`);

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
