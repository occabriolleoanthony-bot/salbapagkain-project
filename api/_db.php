<?php
declare(strict_types=1);

// Shared database connection, JSON helpers, and safe error handling.
// Every endpoint includes this helper with: require __DIR__ . '/_db.php';

function json_out($data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function json_in(): array {
    $raw = file_get_contents('php://input') ?: '';
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}


function db(): PDO {
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $serverConfig = __DIR__ . '/../../config.php';
    $localConfig = __DIR__ . '/config.local.php';

    if (is_file($serverConfig)) {
        $config = require $serverConfig;
    } elseif (is_file($localConfig)) {
        $config = require $localConfig;
    } else {
        json_out([
            'error' => 'Database configuration is missing.'
        ], 500);
    }

    // These four settings are required.
    $required = ['db_host', 'db_name', 'db_user', 'db_pass'];

    foreach ($required as $key) {
        if (!array_key_exists($key, $config)) {
            json_out([
                'error' => 'Database configuration is incomplete.'
            ], 500);
        }
    }

    // Use the configured port, or default to MySQL port 3306.
    $dbPort = !empty($config['db_port'])
        ? (int)$config['db_port']
        : 3306;

    $pdo = new PDO(
        "mysql:host={$config['db_host']};port={$dbPort};dbname={$config['db_name']};charset=utf8mb4",
        (string)$config['db_user'],
        (string)$config['db_pass'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false
        ]
    );

    return $pdo;
}


function request_method(): string {
    return strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
}

function require_id(): int {
    $id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
    if (!$id || $id < 1) json_out(['error' => 'A valid id query parameter is required.'], 400);
    return $id;
}

function method_not_allowed(array $allowed): void {
    header('Allow: ' . implode(', ', $allowed));
    json_out(['error' => 'Method not allowed.'], 405);
}

set_exception_handler(function (Throwable $e): void {
    error_log('[SalbaPagkain API] ' . $e->getMessage() . ' at ' . $e->getFile() . ':' . $e->getLine());
    json_out(['error' => 'Server error. Check the PHP error log.'], 500);
});
