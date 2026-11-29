
<?php

require __DIR__ . '/_db.php';

db()->query('SELECT 1');

json_out([
    'api' => 'ok',
    'database' => 'ok',
    'php' => PHP_VERSION,
    'time' => date('c')
]);
