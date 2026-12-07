
<?php

require __DIR__ . '/_db.php';

$healthCheck = db()->prepare('SELECT 1');
$healthCheck->execute();

json_out([
    'api' => 'ok',
    'database' => 'ok',
    'php' => PHP_VERSION,
    'time' => date('c')
]);
