<?php
declare(strict_types=1);

// Business rules shared by the resource endpoints. Include _db.php first.

function expire_old_food_posts(): void {
    $expire = db()->prepare(
        "UPDATE food_posts
         SET status = 'expired'
         WHERE status = 'available' AND best_before <= NOW()"
    );
    $expire->execute();
}

function ensure_claimable_food_post(int $foodPostId): array {
    expire_old_food_posts();

    $stmt = db()->prepare(
        "SELECT fp.id, fp.donor_id, fp.item, fp.quantity, fp.best_before, fp.status,
                donor.is_verified AS donor_verified
         FROM food_posts fp
         INNER JOIN users donor ON donor.id = fp.donor_id
         WHERE fp.id = ?
         LIMIT 1"
    );
    $stmt->execute([$foodPostId]);
    $post = $stmt->fetch();

    if (!$post) json_out(['error' => 'Food post not found.'], 404);
    if ($post['status'] !== 'available') {
        json_out(['error' => 'This food post is not available. It may already be claimed or expired.'], 409);
    }
    if (strtotime($post['best_before']) <= time()) {
        json_out(['error' => 'This food post has passed its best-before time.'], 409);
    }
    if ((int)$post['donor_verified'] !== 1) {
        json_out(['error' => 'This food post belongs to a donor who is not verified.'], 409);
    }
    return $post;
}

function validate_food_post(array $input): array {
    $item = trim((string)($input['item'] ?? ''));
    $quantity = filter_var($input['quantity'] ?? null, FILTER_VALIDATE_INT);
    $bestBefore = trim((string)($input['best_before'] ?? ''));
    $description = trim((string)($input['description'] ?? ''));

    if ($item === '' || mb_strlen($item) > 160) {
        json_out(['error' => 'Item is required and must be 160 characters or fewer.'], 422);
    }
    if ($quantity === false || $quantity < 1) {
        json_out(['error' => 'Quantity must be a whole number greater than zero.'], 422);
    }

    $date = DateTime::createFromFormat('Y-m-d H:i:s', $bestBefore);
    $dateErrors = DateTime::getLastErrors();
    if (!$date || ($dateErrors !== false && ($dateErrors['warning_count'] > 0 || $dateErrors['error_count'] > 0))
        || $date->format('Y-m-d H:i:s') !== $bestBefore) {
        json_out(['error' => 'best_before must use YYYY-MM-DD HH:MM:SS format.'], 422);
    }
    if ($date->getTimestamp() <= time()) {
        json_out(['error' => 'Best-before time must be in the future.'], 422);
    }
    if (mb_strlen($description) > 2000) {
        json_out(['error' => 'Description must be 2000 characters or fewer.'], 422);
    }

    return [
        'item' => $item,
        'quantity' => (int)$quantity,
        'best_before' => $bestBefore,
        'description' => $description === '' ? null : $description
    ];
}
