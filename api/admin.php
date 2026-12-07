<?php
declare(strict_types=1);

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';

$method = request_method();

switch ($method) {
    case 'GET':
        require_role(['admin']);
        $stmt = db()->prepare(
            "SELECT id, name, email, role, is_verified, created_at
             FROM users ORDER BY created_at DESC"
        );
        $stmt->execute();
        json_out(['data' => $stmt->fetchAll()]);

    case 'PUT':
        require_role(['admin']);
        $id = require_id();
        $input = json_in();
        $verified = filter_var($input['is_verified'] ?? null, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
        if ($verified === null) json_out(['error' => 'is_verified must be true or false.'], 422);

        $find = db()->prepare("SELECT id, role FROM users WHERE id = ? AND role IN ('food_donor', 'partner_group')");
        $find->execute([$id]);
        if (!$find->fetch()) json_out(['error' => 'Donor or partner group not found.'], 404);

        db()->prepare('UPDATE users SET is_verified = ? WHERE id = ?')->execute([$verified ? 1 : 0, $id]);
        json_out(['message' => 'Account verification updated.']);

    default:
        method_not_allowed(['GET', 'PUT']);
}
