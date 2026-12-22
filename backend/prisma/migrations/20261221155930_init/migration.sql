-- CreateTable
CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `role` ENUM('fan', 'admin') NOT NULL DEFAULT 'fan',
    `avatar_url` VARCHAR(500) NULL,
    `avatar_public_id` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `teams` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(16) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `logo_url` VARCHAR(500) NULL,
    `logo_public_id` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `teams_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `players` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(120) NOT NULL,
    `role` ENUM('batter', 'bowler', 'all_rounder', 'wicket_keeper') NOT NULL,
    `jersey_number` INTEGER NULL,
    `image_url` VARCHAR(500) NULL,
    `image_public_id` VARCHAR(255) NULL,
    `team_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `players_team_id_idx`(`team_id`),
    UNIQUE INDEX `players_team_id_name_key`(`team_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `matches` (
    `id` VARCHAR(64) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `format` ENUM('T20', 'ODI', 'TEST') NOT NULL DEFAULT 'T20',
    `overs_per_innings` INTEGER NOT NULL DEFAULT 20,
    `status` ENUM('upcoming', 'live', 'innings_break', 'completed') NOT NULL DEFAULT 'live',
    `current_innings` INTEGER NOT NULL DEFAULT 1,
    `last_seq` INTEGER NOT NULL DEFAULT 0,
    `is_demo` BOOLEAN NOT NULL DEFAULT false,
    `team_a_id` INTEGER NOT NULL,
    `team_b_id` INTEGER NOT NULL,
    `innings1_batting_team_id` INTEGER NULL,
    `innings2_batting_team_id` INTEGER NULL,
    `innings1_summary` TEXT NULL,
    `innings2_summary` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `matches_status_idx`(`status`),
    INDEX `matches_team_a_id_idx`(`team_a_id`),
    INDEX `matches_team_b_id_idx`(`team_b_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `balls` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `match_id` VARCHAR(64) NOT NULL,
    `seq` INTEGER NOT NULL,
    `innings` INTEGER NOT NULL,
    `over_number` INTEGER NOT NULL,
    `ball_in_over` INTEGER NOT NULL,
    `is_legal` BOOLEAN NOT NULL DEFAULT true,
    `runs_off_bat` INTEGER NOT NULL DEFAULT 0,
    `extra_runs` INTEGER NOT NULL DEFAULT 0,
    `total_runs` INTEGER NOT NULL DEFAULT 0,
    `extra_type` ENUM('none', 'wide', 'no_ball', 'bye', 'leg_bye') NOT NULL DEFAULT 'none',
    `is_wicket` BOOLEAN NOT NULL DEFAULT false,
    `wicket_type` ENUM('bowled', 'caught', 'lbw', 'run_out', 'stumped', 'hit_wicket') NULL,
    `striker_id` INTEGER NOT NULL,
    `non_striker_id` INTEGER NOT NULL,
    `bowler_id` INTEGER NOT NULL,
    `dismissed_player_id` INTEGER NULL,
    `commentary` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `balls_match_id_innings_over_number_idx`(`match_id`, `innings`, `over_number`),
    INDEX `balls_striker_id_idx`(`striker_id`),
    INDEX `balls_bowler_id_idx`(`bowler_id`),
    UNIQUE INDEX `balls_match_id_seq_key`(`match_id`, `seq`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `predictions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `match_id` VARCHAR(64) NOT NULL,
    `innings` INTEGER NOT NULL,
    `over_number` INTEGER NOT NULL,
    `bucket` ENUM('0-5', '6-10', '11+') NOT NULL,
    `actual_runs` INTEGER NULL,
    `points_awarded` INTEGER NULL,
    `scored_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `predictions_match_id_innings_over_number_idx`(`match_id`, `innings`, `over_number`),
    INDEX `predictions_match_id_user_id_idx`(`match_id`, `user_id`),
    UNIQUE INDEX `predictions_user_id_match_id_innings_over_number_key`(`user_id`, `match_id`, `innings`, `over_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_messages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `match_id` VARCHAR(64) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `text` VARCHAR(500) NOT NULL,
    `moderation_status` ENUM('approved', 'blocked') NOT NULL DEFAULT 'approved',
    `moderation_reason` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `chat_messages_match_id_created_at_idx`(`match_id`, `created_at`),
    INDEX `chat_messages_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `players` ADD CONSTRAINT `players_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matches` ADD CONSTRAINT `matches_team_a_id_fkey` FOREIGN KEY (`team_a_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matches` ADD CONSTRAINT `matches_team_b_id_fkey` FOREIGN KEY (`team_b_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matches` ADD CONSTRAINT `matches_innings1_batting_team_id_fkey` FOREIGN KEY (`innings1_batting_team_id`) REFERENCES `teams`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matches` ADD CONSTRAINT `matches_innings2_batting_team_id_fkey` FOREIGN KEY (`innings2_batting_team_id`) REFERENCES `teams`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `balls` ADD CONSTRAINT `balls_match_id_fkey` FOREIGN KEY (`match_id`) REFERENCES `matches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `balls` ADD CONSTRAINT `balls_striker_id_fkey` FOREIGN KEY (`striker_id`) REFERENCES `players`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `balls` ADD CONSTRAINT `balls_non_striker_id_fkey` FOREIGN KEY (`non_striker_id`) REFERENCES `players`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `balls` ADD CONSTRAINT `balls_bowler_id_fkey` FOREIGN KEY (`bowler_id`) REFERENCES `players`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `balls` ADD CONSTRAINT `balls_dismissed_player_id_fkey` FOREIGN KEY (`dismissed_player_id`) REFERENCES `players`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `predictions` ADD CONSTRAINT `predictions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `predictions` ADD CONSTRAINT `predictions_match_id_fkey` FOREIGN KEY (`match_id`) REFERENCES `matches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_messages` ADD CONSTRAINT `chat_messages_match_id_fkey` FOREIGN KEY (`match_id`) REFERENCES `matches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_messages` ADD CONSTRAINT `chat_messages_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
