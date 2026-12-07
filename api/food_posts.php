<?php
declare(strict_types=1);

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';
require __DIR__ . '/_rules.php';

$method = request_method();

switch ($method) {
    case 'GET':
        $user = require_login();
        expire_old_food_posts();

        $search = trim((string)($_GET['search'] ?? ''));
        $page = max(1, (int)($_GET['page'] ?? 1));
        $limit = 20;
        $offset = ($page - 1) * $limit;

        // Donors see their own posts, including claimed and expired records.
        // Partners see only available food from verified donors.
        // Admins can inspect every food post.
        if ($user['role'] === 'food_donor') {
            $where = 'fp.donor_id = ?';
            $params = [(int)$user['id']];
        } elseif ($user['role'] === 'partner_group') {
            $where = "fp.status = 'available' AND fp.best_before > NOW() AND donor.is_verified = 1";
            $params = [];
        } else {
            $where = '1 = 1';
            $params = [];
        }

        if ($search !== '') {
           $where .= ' AND fp.item LIKE ?';
            $params[] = '%' . $search . '%';
        }

        $count = db()->prepare(
            "SELECT COUNT(*) FROM food_posts fp
             INNER JOIN users donor ON donor.id = fp.donor_id
             WHERE $where"
        );
        $count->execute($params);
        $total = (int)$count->fetchColumn();

        $orderBy = $user['role'] === 'partner_group'
    ? 'fp.best_before ASC, fp.created_at DESC, fp.id DESC'
    : 'fp.created_at DESC, fp.id DESC';

        $stmt = db()->prepare(
            "SELECT fp.id, fp.donor_id, donor.name AS donor_name,
                    fp.item, fp.quantity, fp.best_before, fp.description, fp.status, fp.created_at
             FROM food_posts fp
             INNER JOIN users donor ON donor.id = fp.donor_id
             WHERE $where
             ORDER BY $orderBy
             LIMIT ? OFFSET ?"
        );
        $i = 1;
        foreach ($params as $param) $stmt->bindValue($i++, $param);
        $stmt->bindValue($i++, $limit, PDO::PARAM_INT);
        $stmt->bindValue($i, $offset, PDO::PARAM_INT);
        $stmt->execute();

        json_out([
            'data' => $stmt->fetchAll(),
            'pagination' => [
                'page' => $page,
                'per_page' => $limit,
                'total' => $total,
                'total_pages' => (int)ceil($total / $limit)
            ]
        ]);

    case 'POST':
        $user = require_role(['food_donor']);
        require_verified_donor($user);
        $data = validate_food_post(json_in());

        $stmt = db()->prepare(
            "INSERT INTO food_posts (donor_id, item, quantity, best_before, description, status)
             VALUES (?, ?, ?, ?, ?, 'available')"
        );
        $stmt->execute([
            (int)$user['id'], $data['item'], $data['quantity'],
            $data['best_before'], $data['description']
        ]);
        json_out(['message' => 'Food post created.', 'id' => (int)db()->lastInsertId()], 201);

    case 'PUT':
        $user = require_role(['food_donor', 'admin']);
        $id = require_id();
        $data = validate_food_post(json_in());

        $find = db()->prepare('SELECT id, donor_id, status FROM food_posts WHERE id = ?');
        $find->execute([$id]);
        $post = $find->fetch();
        if (!$post) json_out(['error' => 'Food post not found.'], 404);
        if ($user['role'] === 'food_donor' && (int)$post['donor_id'] !== (int)$user['id']) {
            json_out(['error' => 'You can only update your own food posts.'], 403);
        }
        if ($post['status'] !== 'available') {
            json_out(['error' => 'Only available food posts can be updated.'], 409);
        }

        $stmt = db()->prepare(
            'UPDATE food_posts SET item = ?, quantity = ?, best_before = ?, description = ?
             WHERE id = ?'
        );
        $stmt->execute([$data['item'], $data['quantity'], $data['best_before'], $data['description'], $id]);
        json_out(['message' => 'Food post updated.']);

    case 'DELETE':
        $user = require_role(['food_donor', 'admin']);
        $id = require_id();

        $find = db()->prepare('SELECT id, donor_id, status FROM food_posts WHERE id = ?');
        $find->execute([$id]);
        $post = $find->fetch();
        if (!$post) json_out(['error' => 'Food post not found.'], 404);
        if ($user['role'] === 'food_donor' && (int)$post['donor_id'] !== (int)$user['id']) {
            json_out(['error' => 'You can only delete your own food posts.'], 403);
        }
        if ($post['status'] === 'claimed') {
            json_out(['error' => 'A claimed food post cannot be deleted.'], 409);
        }

        // Soft-delete: retain the row for history and foreign-key safety.
        db()->prepare("UPDATE food_posts SET status = 'removed' WHERE id = ?")->execute([$id]);
        json_out(['message' => 'Food post removed.']);

    default:
        method_not_allowed(['GET', 'POST', 'PUT', 'DELETE']);
}
