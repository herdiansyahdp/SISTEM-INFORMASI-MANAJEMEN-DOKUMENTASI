-- AlterTable
ALTER TABLE `assignments` ADD COLUMN `confirmation_deadline` DATETIME(3) NULL,
    ADD COLUMN `event_task_id` INTEGER NULL,
    ADD COLUMN `rejection_reason` VARCHAR(500) NULL,
    ADD COLUMN `status` ENUM('MENUNGGU_KONFIRMASI', 'DITERIMA', 'DITOLAK', 'BERJALAN', 'SELESAI', 'DIBATALKAN') NOT NULL DEFAULT 'MENUNGGU_KONFIRMASI';

-- CreateTable
CREATE TABLE `event_tasks` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `event_id` INTEGER NOT NULL,
    `service_id` INTEGER NOT NULL,
    `required_member_count` INTEGER NOT NULL DEFAULT 1,
    `role_note` VARCHAR(255) NULL,
    `staffing_deadline` DATETIME(3) NULL,
    `status` ENUM('BELUM_DIMULAI', 'SIAP_DIKERJAKAN', 'BERJALAN', 'SELESAI', 'DIBATALKAN') NOT NULL DEFAULT 'BELUM_DIMULAI',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `event_tasks_status_idx`(`status`),
    INDEX `event_tasks_event_id_status_idx`(`event_id`, `status`),
    INDEX `event_tasks_service_id_status_idx`(`service_id`, `status`),
    INDEX `event_tasks_staffing_deadline_idx`(`staffing_deadline`),
    CONSTRAINT `event_tasks_required_member_count_check` CHECK (`required_member_count` >= 1),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `assignment_status_history` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `assignment_id` INTEGER NOT NULL,
    `from_status` ENUM('MENUNGGU_KONFIRMASI', 'DITERIMA', 'DITOLAK', 'BERJALAN', 'SELESAI', 'DIBATALKAN') NULL,
    `to_status` ENUM('MENUNGGU_KONFIRMASI', 'DITERIMA', 'DITOLAK', 'BERJALAN', 'SELESAI', 'DIBATALKAN') NOT NULL,
    `rejection_reason` VARCHAR(500) NULL,
    `changed_by_user_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `assignment_status_history_assignment_id_created_at_idx`(`assignment_id`, `created_at`),
    INDEX `assignment_status_history_changed_by_user_id_idx`(`changed_by_user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `assignments_member_id_status_idx` ON `assignments`(`member_id`, `status`);

-- CreateIndex
CREATE INDEX `assignments_event_task_id_status_idx` ON `assignments`(`event_task_id`, `status`);

-- CreateIndex
CREATE INDEX `assignments_status_confirmation_deadline_idx` ON `assignments`(`status`, `confirmation_deadline`);

-- AddForeignKey
ALTER TABLE `event_tasks` ADD CONSTRAINT `event_tasks_event_id_fkey` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `event_tasks` ADD CONSTRAINT `event_tasks_service_id_fkey` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `assignments` ADD CONSTRAINT `assignments_event_task_id_fkey` FOREIGN KEY (`event_task_id`) REFERENCES `event_tasks`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `assignment_status_history` ADD CONSTRAINT `assignment_status_history_assignment_id_fkey` FOREIGN KEY (`assignment_id`) REFERENCES `assignments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `assignment_status_history` ADD CONSTRAINT `assignment_status_history_changed_by_user_id_fkey` FOREIGN KEY (`changed_by_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
