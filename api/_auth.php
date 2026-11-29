<?php
declare(strict_types=1);

// Login session and role checks. Include _db.php before this file.

function start_api_session(): void {
    if (session_status() !== PHP_SESSION_ACTIVE) {
        $secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
        session_set_cookie_params([
            'httponly' => true,
            'secure' => $secure,
            'samesite' => 'Lax'
        ]);
        session_start();
    }
}

function current_user(): ?array {
    start_api_session();

    if (empty($_SESSION['user_id'])) {
        return null;
    }

    $stmt = db()->prepare(
        'SELECT id, name, email, role, is_verified
         FROM users WHERE id = ? LIMIT 1'
    );

    $stmt->execute([(int)$_SESSION['user_id']]);
    $user = $stmt->fetch();

    return $user ?: null;
}

function require_login(): array {
    $user = current_user();

    if (!$user) {
        json_out(['error' => 'Please log in first.'], 401);
    }

    return $user;
}

function require_role(array $roles): array {
    $user = require_login();

    if (!in_array($user['role'], $roles, true)) {
        json_out(['error' => 'You do not have permission to do this.'], 403);
    }

    return $user;
}

function require_verified_partner(array $user): void {
    if ($user['role'] === 'partner_group' && (int)$user['is_verified'] !== 1) {
        json_out(['error' => 'Your partner group must be verified before claiming food.'], 403);
    }
}

function require_verified_donor(array $user): void {
    if ($user['role'] === 'food_donor' && (int)$user['is_verified'] !== 1) {
        json_out(['error' => 'Your donor account must be verified before creating food posts.'], 403);
    }
}