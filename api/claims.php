<?php
declare(strict_types=1);

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';
require __DIR__ . '/_rules.php';

$method = request_method();

switch ($method) {
    case 'GET':
        $user = require_login();
        if ($user['role'] === 'partner_group') {
            $stmt = db()->prepare(
                "SELECT c.id, c.food_post_id, c.partner_group_id, c.status, c.claimed_at,
                        fp.item, fp.quantity, fp.best_before
                 FROM claims c INNER JOIN food_posts fp ON fp.id = c.food_post_id
                 WHERE c.partner_group_id = ? ORDER BY c.claimed_at DESC"
            );
            $stmt->execute([(int)$user['id']]);
        } elseif ($user['role'] === 'food_donor') {
            $stmt = db()->prepare(
                "SELECT c.id, c.food_post_id, c.partner_group_id, c.status, c.claimed_at,
                        fp.item, fp.quantity, fp.best_before
                 FROM claims c INNER JOIN food_posts fp ON fp.id = c.food_post_id
                 WHERE fp.donor_id = ? ORDER BY c.claimed_at DESC"
            );
            $stmt->execute([(int)$user['id']]);
        } else {
            $stmt = db()->query(
                "SELECT c.id, c.food_post_id, c.partner_group_id, c.status, c.claimed_at,
                        fp.item, fp.quantity, fp.best_before
                 FROM claims c INNER JOIN food_posts fp ON fp.id = c.food_post_id
                 ORDER BY c.claimed_at DESC"
            );
        }
        json_out(['data' => $stmt->fetchAll()]);

    case 'POST':
        $user = require_role(['partner_group']);
        require_verified_partner($user);
        $input = json_in();
        $foodPostId = filter_var($input['food_post_id'] ?? null, FILTER_VALIDATE_INT);
        if (!$foodPostId || $foodPostId < 1) json_out(['error' => 'A valid food_post_id is required.'], 422);

        // Lock the food post. This makes two partners claiming at once take turns.
        $pdo = db();
        $pdo->beginTransaction();
        try {
            $lock = $pdo->prepare('SELECT id FROM food_posts WHERE id = ? FOR UPDATE');
            $lock->execute([(int)$foodPostId]);
            if (!$lock->fetch()) {
                $pdo->rollBack();
                json_out(['error' => 'Food post not found.'], 404);
            }

            $post = ensure_claimable_food_post((int)$foodPostId);
            $insert = $pdo->prepare(
                "INSERT INTO claims (food_post_id, partner_group_id, status)
                 VALUES (?, ?, 'pending')"
            );
            $insert->execute([(int)$foodPostId, (int)$user['id']]);
            $claimId = (int)$pdo->lastInsertId(); // Save claim ID before inserting/updating pickup.

            $pdo->prepare("UPDATE food_posts SET status = 'claimed' WHERE id = ?")
                ->execute([(int)$foodPostId]);

            // Reuse a cancelled pickup row if this food post is claimed again.
            $pdo->prepare(
                "INSERT INTO pickups (food_post_id, donor_id, partner_group_id, pickup_status)
                 VALUES (?, ?, ?, 'pending')
                 ON DUPLICATE KEY UPDATE
                    donor_id = VALUES(donor_id),
                    partner_group_id = VALUES(partner_group_id),
                    pickup_status = 'pending',
                    pickup_time = NULL,
                    confirmed_at = NULL,
                    notes = NULL"
            )->execute([(int)$foodPostId, (int)$post['donor_id'], (int)$user['id']]);

            $pdo->commit();
            json_out(['message' => 'Food claimed successfully. Other partners can no longer claim it.', 'id' => $claimId], 201);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if ($e->getCode() === '23000') {
                json_out(['error' => 'This food post has already been claimed.'], 409);
            }
            throw $e;
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }

    case 'PUT':
        $user = require_role(['partner_group', 'admin']);
        $id = require_id();
        $input = json_in();
        $status = (string)($input['status'] ?? '');
        if (!in_array($status, ['cancelled', 'completed'], true)) {
            json_out(['error' => 'Status must be cancelled or completed.'], 422);
        }

        $pdo = db();
        $pdo->beginTransaction();
        try {
            // Find the related post, then lock it before changing claim state.
            $find = $pdo->prepare('SELECT food_post_id FROM claims WHERE id = ?');
            $find->execute([$id]);
            $foodPostId = $find->fetchColumn();
            if (!$foodPostId) {
                $pdo->rollBack();
                json_out(['error' => 'Claim not found.'], 404);
            }

            $lockPost = $pdo->prepare('SELECT id FROM food_posts WHERE id = ? FOR UPDATE');
            $lockPost->execute([(int)$foodPostId]);
            $lockPost->fetch();

            $findClaim = $pdo->prepare('SELECT id, partner_group_id, status FROM claims WHERE id = ? FOR UPDATE');
            $findClaim->execute([$id]);
            $claim = $findClaim->fetch();
            if (!$claim) {
                $pdo->rollBack();
                json_out(['error' => 'Claim not found.'], 404);
            }
            if ($user['role'] === 'partner_group' && (int)$claim['partner_group_id'] !== (int)$user['id']) {
                $pdo->rollBack();
                json_out(['error' => 'You can only update your own claims.'], 403);
            }
            if ($claim['status'] !== 'pending') {
                $pdo->rollBack();
                json_out(['error' => 'Only pending claims can be changed.'], 409);
            }

            $pdo->prepare('UPDATE claims SET status = ? WHERE id = ?')->execute([$status, $id]);
            if ($status === 'completed') {
                $pdo->prepare("UPDATE pickups SET pickup_status = 'completed' WHERE food_post_id = ?")
                    ->execute([(int)$foodPostId]);
            }
            if ($status === 'cancelled') {
                $pdo->prepare(
                    "UPDATE food_posts
                     SET status = CASE WHEN best_before > NOW() THEN 'available' ELSE 'expired' END
                     WHERE id = ?"
                )->execute([(int)$foodPostId]);
                $pdo->prepare("UPDATE pickups SET pickup_status = 'cancelled' WHERE food_post_id = ?")
                    ->execute([(int)$foodPostId]);
            }

            $pdo->commit();
            json_out(['message' => 'Claim updated.']);
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }

    case 'DELETE':
        $user = require_role(['partner_group', 'admin']);
        $id = require_id();

        $pdo = db();
        $pdo->beginTransaction();
        try {
            $find = $pdo->prepare('SELECT food_post_id FROM claims WHERE id = ?');
            $find->execute([$id]);
            $foodPostId = $find->fetchColumn();
            if (!$foodPostId) {
                $pdo->rollBack();
                json_out(['error' => 'Claim not found.'], 404);
            }

            $lockPost = $pdo->prepare('SELECT id FROM food_posts WHERE id = ? FOR UPDATE');
            $lockPost->execute([(int)$foodPostId]);
            $lockPost->fetch();

            $findClaim = $pdo->prepare('SELECT id, partner_group_id, status FROM claims WHERE id = ? FOR UPDATE');
            $findClaim->execute([$id]);
            $claim = $findClaim->fetch();
            if (!$claim) {
                $pdo->rollBack();
                json_out(['error' => 'Claim not found.'], 404);
            }
            if ($user['role'] === 'partner_group' && (int)$claim['partner_group_id'] !== (int)$user['id']) {
                $pdo->rollBack();
                json_out(['error' => 'You can only delete your own claims.'], 403);
            }
            if ($claim['status'] !== 'pending') {
                $pdo->rollBack();
                json_out(['error' => 'Only pending claims can be deleted.'], 409);
            }

            $pdo->prepare('DELETE FROM claims WHERE id = ?')->execute([$id]);
            $pdo->prepare('DELETE FROM pickups WHERE food_post_id = ?')->execute([(int)$foodPostId]);
            $pdo->prepare(
                "UPDATE food_posts
                 SET status = CASE WHEN best_before > NOW() THEN 'available' ELSE 'expired' END
                 WHERE id = ?"
            )->execute([(int)$foodPostId]);

            $pdo->commit();
            json_out(['message' => 'Claim deleted.']);
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }

    default:
        method_not_allowed(['GET', 'POST', 'PUT', 'DELETE']);
}
