-- =====================================================
-- SALBAPAGKAIN: SURPLUS FOOD RESCUE
-- IT304 - ACTIVITY #3: DATABASE
--
-- This schema is aligned with the current PHP API files:
--   food_posts.php, claims.php, pickups.php, admin.php
--
-- Import into the database named: salbapagkain_db
-- Re-importing resets these four project tables and their
-- sample records. Export/backup any data you need first.
-- =====================================================

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS pickups;
DROP TABLE IF EXISTS claims;
DROP TABLE IF EXISTS food_posts;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================
-- TABLE 1: USERS
-- Stores food donors, partner groups, and administrators.
-- =====================================================

CREATE TABLE users (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(191) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('food_donor', 'partner_group', 'admin') NOT NULL,
    is_verified TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================
-- TABLE 2: FOOD POSTS
-- description is used by food_posts.php for create, read,
-- update, and search. 'removed' is used for soft deletion.
-- =====================================================

CREATE TABLE food_posts (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    donor_id INT UNSIGNED NOT NULL,
    item VARCHAR(160) NOT NULL,
    quantity INT UNSIGNED NOT NULL,
    best_before DATETIME NOT NULL,
    description TEXT DEFAULT NULL,
    status ENUM('available', 'claimed', 'expired', 'removed')
        NOT NULL DEFAULT 'available',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_food_status_best_before (status, best_before),
    INDEX idx_food_donor (donor_id),
    CONSTRAINT fk_food_donor
        FOREIGN KEY (donor_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================
-- TABLE 3: CLAIMS
-- These are the exact claim states used by claims.php.
-- A post may be claimed again after a previous claim is
-- cancelled, so food_post_id is indexed but not UNIQUE.
-- =====================================================

CREATE TABLE claims (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    food_post_id INT UNSIGNED NOT NULL,
    partner_group_id INT UNSIGNED NOT NULL,
    status ENUM('pending', 'cancelled', 'completed')
        NOT NULL DEFAULT 'pending',
    claimed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_claim_post (food_post_id, status),
    INDEX idx_claim_partner (partner_group_id),
    CONSTRAINT fk_claim_food
        FOREIGN KEY (food_post_id) REFERENCES food_posts(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_claim_partner
        FOREIGN KEY (partner_group_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================
-- TABLE 4: PICKUPS
-- These columns and statuses are used by pickups.php.
-- =====================================================

CREATE TABLE pickups (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    food_post_id INT UNSIGNED NOT NULL,
    donor_id INT UNSIGNED NOT NULL,
    partner_group_id INT UNSIGNED NOT NULL,
    pickup_status ENUM('pending', 'confirmed', 'completed', 'cancelled', 'missed')
        NOT NULL DEFAULT 'pending',
    pickup_time DATETIME DEFAULT NULL,
    confirmed_at DATETIME DEFAULT NULL,
    notes TEXT DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_food_pickup (food_post_id),
    INDEX idx_pickup_donor (donor_id),
    INDEX idx_pickup_partner (partner_group_id),
    INDEX idx_pickup_status (pickup_status),
    CONSTRAINT fk_pickup_food
        FOREIGN KEY (food_post_id) REFERENCES food_posts(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_pickup_donor
        FOREIGN KEY (donor_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_pickup_partner
        FOREIGN KEY (partner_group_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================
-- SAMPLE DATA: USERS
-- All passwords are stored as password_hash values.
-- Donor One's hash matches the password used in the tested
-- local setup; the other hashes match the seeded test logins.
-- =====================================================

INSERT INTO users
(id, name, email, password_hash, role, is_verified)
VALUES
(1, 'System Administrator',
 'admin@salbapagkain.test',
 '$2y$12$6WNUml2lCmMEfMnNeC2yqObtJEeIDYgYYYlVdppcHs3wYaPjfoYni',
 'admin', 1),
(2, 'Donor One',
 'donor@salbapagkain.test',
 '$2y$12$zI9yPUeb.J3IP9Hw9GVrm.xocOz2FfOkaxf5ZFflNOYkFM2CkHOhi',
 'food_donor', 1),
(3, 'Donor Two',
 'donor2@salbapagkain.test',
 '$2y$12$mDYemHxhzhBXLa3WSHDMMukDxwy4tCqNEVrIKRBXXqdX2siN/ykgS',
 'food_donor', 1),
(4, 'Partner Group One',
 'partner1@salbapagkain.test',
 '$2y$12$i2M/gO4xnf9Jo7GL9x7cYulquG6cv5Y6mfjLI5YQxPkm3M9QwQ5ra',
 'partner_group', 1),
(5, 'Partner Group Two',
 'partner2@salbapagkain.test',
 '$2y$12$i2M/gO4xnf9Jo7GL9x7cYulquG6cv5Y6mfjLI5YQxPkm3M9QwQ5ra',
 'partner_group', 1),
(6, 'Pending Partner',
 'pending.partner@salbapagkain.test',
 '$2y$12$i2M/gO4xnf9Jo7GL9x7cYulquG6cv5Y6mfjLI5YQxPkm3M9QwQ5ra',
 'partner_group', 0),
(7, 'Pending Donor',
 'pending.donor@salbapagkain.test',
 '$2y$12$mDYemHxhzhBXLa3WSHDMMukDxwy4tCqNEVrIKRBXXqdX2siN/ykgS',
 'food_donor', 0);

-- =====================================================
-- SAMPLE DATA: FOOD POSTS
-- 1: available valid post (PASS case)
-- 2: past best-before time (automatic expiry / FAIL case)
-- 3: already claimed post (second claim must fail)
-- 4: another valid available post
-- 5: another donor's available post (ownership test)
-- Posts 4 and 5 stay valid for several days so testing is
-- less likely to fail just because time passed.
-- =====================================================

INSERT INTO food_posts
(id, donor_id, item, quantity, best_before, description, status)
VALUES
(1, 2, 'Fresh Pandesal', 30,
 DATE_ADD(NOW(), INTERVAL 7 DAY),
 'Fresh bread available for a partner group.', 'available'),
(2, 2, 'Expired Bread', 20,
 DATE_SUB(NOW(), INTERVAL 1 HOUR),
 'Sample post with a best-before time in the past.', 'available'),
(3, 2, 'Assorted Pastries', 12,
 DATE_ADD(NOW(), INTERVAL 7 DAY),
 'Sample post already claimed by Partner Group One.', 'claimed'),
(4, 2, 'Bottled Water', 24,
 DATE_ADD(NOW(), INTERVAL 7 DAY),
 'Available sample post for pickup tests.', 'available'),
(5, 3, 'Fresh Buns', 18,
 DATE_ADD(NOW(), INTERVAL 7 DAY),
 'Available sample post owned by Donor Two.', 'available');

-- =====================================================
-- SAMPLE DATA: CLAIMS
-- Food Post 3 is already claimed by Partner Group One.
-- =====================================================

INSERT INTO claims
(id, food_post_id, partner_group_id, status)
VALUES
(1, 3, 4, 'pending');

-- =====================================================
-- SAMPLE DATA: PICKUPS
-- One pending pickup is linked to the sample claim above.
-- =====================================================

INSERT INTO pickups
(id, food_post_id, donor_id, partner_group_id, pickup_status, pickup_time)
VALUES
(1, 3, 2, 4, 'pending', DATE_ADD(NOW(), INTERVAL 2 HOUR));

-- =====================================================
-- END OF DATABASE
-- Tables: users, food_posts, claims, pickups
-- =====================================================
