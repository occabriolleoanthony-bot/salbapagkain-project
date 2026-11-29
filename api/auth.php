<?php
declare(strict_types=1);

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';

$method = request_method();

switch ($method) {
    case 'POST':
        $input = json_in();
        $email = strtolower(trim((string)($input['email'] ?? '')));
        $password = (string)($input['password'] ?? '');

        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') {
            json_out(['error' => 'A valid email and password are required.'], 422);
        }

        $stmt = db()->prepare(
            'SELECT id, name, email, password_hash, role, is_verified
             FROM users WHERE email = ? LIMIT 1'
        );
        $stmt->execute([$email]);
        $account = $stmt->fetch();

        if (!$account || !password_verify($password, $account['password_hash'])) {
            json_out(['error' => 'Email or password is incorrect.'], 401);
        }

        start_api_session();
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int)$account['id'];

        unset($account['password_hash']);

        json_out(['message' => 'Login successful.', 'user' => $account]);

    case 'GET':
        $user = current_user();

        if (!$user) {
            json_out(['user' => null], 200);
        }

        json_out(['user' => $user]);

    case 'DELETE':
        start_api_session();
        $_SESSION = [];

        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params['path'],
                $params['domain'],
                $params['secure'],
                $params['httponly']
            );
        }

        session_destroy();
        json_out(['message' => 'Logged out.']);

    default:
        method_not_allowed(['GET', 'POST', 'DELETE']);
}