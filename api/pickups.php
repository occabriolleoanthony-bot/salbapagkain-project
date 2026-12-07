<?php
declare(strict_types=1);

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';

$method = request_method();

switch ($method) {
    case 'GET':
        $user = require_login();

        if ($user['role'] === 'food_donor') {
            $stmt = db()->prepare(
                "SELECT p.id, p.food_post_id, p.donor_id, p.partner_group_id,
                        p.pickup_status, p.pickup_time, p.confirmed_at, p.notes,
                        fp.item, fp.quantity, partner.name AS partner_name
                 FROM pickups p
                 INNER JOIN food_posts fp ON fp.id = p.food_post_id
                 INNER JOIN users partner ON partner.id = p.partner_group_id
                 WHERE p.donor_id = ? ORDER BY p.created_at DESC"
            );
            $stmt->execute([(int)$user['id']]);
        } elseif ($user['role'] === 'partner_group') {
            $stmt = db()->prepare(
                "SELECT p.id, p.food_post_id, p.donor_id, p.partner_group_id,
                        p.pickup_status, p.pickup_time, p.confirmed_at, p.notes,
                        fp.item, fp.quantity, donor.name AS donor_name
                 FROM pickups p
                 INNER JOIN food_posts fp ON fp.id = p.food_post_id
                 INNER JOIN users donor ON donor.id = p.donor_id
                 WHERE p.partner_group_id = ? ORDER BY p.created_at DESC"
            );
            $stmt->execute([(int)$user['id']]);
        } else {
            $stmt = db()->prepare(
                "SELECT p.id, p.food_post_id, p.donor_id, p.partner_group_id,
                        p.pickup_status, p.pickup_time, p.confirmed_at, p.notes,
                        fp.item, fp.quantity
                 FROM pickups p INNER JOIN food_posts fp ON fp.id = p.food_post_id
                 ORDER BY p.created_at DESC"
            );
            $stmt->execute();
        }
        json_out(['data' => $stmt->fetchAll()]);

    case 'POST':
        // Donor creates or schedules a pickup record for one of their own claimed posts.
        $user = require_role(['food_donor']);
        $input = json_in();
        $foodPostId = filter_var($input['food_post_id'] ?? null, FILTER_VALIDATE_INT);
        if (!$foodPostId || $foodPostId < 1) json_out(['error' => 'A valid food_post_id is required.'], 422);

       $find = db()->prepare(
    "SELECT fp.id, fp.donor_id, fp.status, c.partner_group_id
     FROM food_posts fp
     LEFT JOIN claims c
        ON c.food_post_id = fp.id
        AND c.status = 'pending'
     WHERE fp.id = ?
     ORDER BY c.claimed_at DESC, c.id DESC
     LIMIT 1");

        $find->execute([(int)$foodPostId]);
        $post = $find->fetch();
        if (!$post) json_out(['error' => 'A claimed food post was not found.'], 404);
        if ((int)$post['donor_id'] !== (int)$user['id']) json_out(['error' => 'You can only schedule pickups for your own food posts.'], 403);

        if ($post['status'] !== 'claimed' || $post['partner_group_id'] === null) {
    json_out(['error' => 'This food post does not have an active claim.'], 409);
}

        $pickupTime = trim((string)($input['pickup_time'] ?? ''));
        if ($pickupTime !== '') {
            $date = DateTime::createFromFormat('Y-m-d H:i:s', $pickupTime);
            if (!$date || $date->format('Y-m-d H:i:s') !== $pickupTime) {
                json_out(['error' => 'pickup_time must use YYYY-MM-DD HH:MM:SS format.'], 422);
            }
        } else {
            $pickupTime = null;
        }

        $stmt = db()->prepare(
            "INSERT INTO pickups (food_post_id, donor_id, partner_group_id, pickup_status, pickup_time, notes)
             VALUES (?, ?, ?, 'pending', ?, ?)
             ON DUPLICATE KEY UPDATE pickup_time = VALUES(pickup_time), notes = VALUES(notes)"
        );
        $stmt->execute([
            (int)$foodPostId, (int)$user['id'], (int)$post['partner_group_id'],
            $pickupTime, trim((string)($input['notes'] ?? '')) ?: null
        ]);
        json_out(['message' => 'Pickup scheduled or updated.', 'id' => (int)db()->lastInsertId()], 201);

       case 'PUT':
        $user = require_role(['food_donor', 'admin']);
        $id = require_id();
        $input = json_in();

        $status = (string)($input['pickup_status'] ?? '');

        if (!in_array($status, ['confirmed', 'completed', 'cancelled', 'missed'], true)) {
            json_out(['error' => 'Invalid pickup status.'], 422);
        }

        $pdo = db();
        $pdo->beginTransaction();

        try {
            $find = $pdo->prepare(
                'SELECT id, food_post_id, donor_id, partner_group_id, pickup_status
                 FROM pickups
                 WHERE id = ?
                 FOR UPDATE'
            );
            $find->execute([$id]);
            $pickup = $find->fetch();

            if (!$pickup) {
                $pdo->rollBack();
                json_out(['error' => 'Pickup not found.'], 404);
            }

            if (
                $user['role'] === 'food_donor' &&
                (int)$pickup['donor_id'] !== (int)$user['id']
            ) {
                $pdo->rollBack();
                json_out(['error' => 'You can only manage your own pickups.'], 403);
            }

            if (in_array($pickup['pickup_status'], ['completed', 'cancelled', 'missed'], true)) {
                $pdo->rollBack();
                json_out(['error' => 'This pickup is already closed.'], 409);
            }

            if ($status === 'completed' && $pickup['pickup_status'] !== 'confirmed') {
                $pdo->rollBack();
                json_out(['error' => 'Confirm the pickup first.'], 409);
            }

            // Synchronize the linked claim.
            if ($status === 'completed') {
                $claimFind = $pdo->prepare(
                    "SELECT id, status
                     FROM claims
                     WHERE food_post_id = ?
                     AND partner_group_id = ?
                     ORDER BY claimed_at DESC
                     LIMIT 1
                     FOR UPDATE"
                );

                $claimFind->execute([
                    (int)$pickup['food_post_id'],
                    (int)$pickup['partner_group_id']
                ]);

                $claim = $claimFind->fetch();

                if (!$claim || !in_array($claim['status'], ['pending', 'completed'], true)) {
                    $pdo->rollBack();
                    json_out(['error' => 'Active claim not found.'], 409);
                }

                if ($claim['status'] === 'pending') {
                    $updateClaim = $pdo->prepare(
                        "UPDATE claims SET status = 'completed' WHERE id = ?"
                    );
                    $updateClaim->execute([(int)$claim['id']]);
                }
            }

            $confirmedAt = $status === 'confirmed'
                ? date('Y-m-d H:i:s')
                : null;

            $updatePickup = $pdo->prepare(
                'UPDATE pickups
                 SET pickup_status = ?,
                     confirmed_at = COALESCE(?, confirmed_at)
                 WHERE id = ?'
            );

            $updatePickup->execute([$status, $confirmedAt, $id]);

            $pdo->commit();

            json_out(['message' => 'Pickup updated successfully.']);

        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }

            throw $e;
        }

    case 'DELETE':
        $user = require_role(['food_donor', 'admin']);
        $id = require_id();
        $find = db()->prepare('SELECT id, donor_id, pickup_status FROM pickups WHERE id = ?');
        $find->execute([$id]);
        $pickup = $find->fetch();
        if (!$pickup) json_out(['error' => 'Pickup not found.'], 404);
        if ($user['role'] === 'food_donor' && (int)$pickup['donor_id'] !== (int)$user['id']) {
            json_out(['error' => 'You can only delete your own pickup records.'], 403);
        }
        if ($pickup['pickup_status'] === 'completed') json_out(['error' => 'Completed pickups cannot be deleted.'], 409);

        db()->prepare('DELETE FROM pickups WHERE id = ?')->execute([$id]);
        json_out(['message' => 'Pickup deleted.']);

    default:
        method_not_allowed(['GET', 'POST', 'PUT', 'DELETE']);
}
