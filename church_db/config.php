<?php
// Database configuration
$localConfigPath = __DIR__ . '/config.local.php';
$localConfig = is_file($localConfigPath) ? require $localConfigPath : [];
if (!is_array($localConfig)) {
  http_response_code(500);
  echo json_encode(['error' => 'Invalid local server configuration.']);
  exit;
}

$host = getenv('DB_HOST') ?: ($localConfig['db_host'] ?? '');
$db   = getenv('DB_NAME') ?: ($localConfig['db_name'] ?? '');
$user = getenv('DB_USER') ?: ($localConfig['db_user'] ?? '');
$dbPassword = getenv('DB_PASS');
$pass = ($dbPassword !== false && $dbPassword !== '') ? $dbPassword : ($localConfig['db_password'] ?? '');
$port = getenv('DB_PORT') ?: ($localConfig['db_port'] ?? '3306');
$charset = 'utf8mb4';

// Environment variables take precedence over the private, untracked local config.
$adminUsername = getenv('ADMIN_USERNAME') ?: ($localConfig['admin_username'] ?? 'LivingWord@2026');
$adminPassword = getenv('ADMIN_PASSWORD');
if ($adminPassword === false || $adminPassword === 'LWS@2626') {
  $adminPassword = $localConfig['admin_password'] ?? false;
}

if (!is_string($host) || !is_string($db) || !is_string($user) || !is_string($pass) ||
    $host === '' || $db === '' || $user === '' || $pass === '') {
  http_response_code(500);
  echo json_encode(['error' => 'Database configuration is missing. Set it in config.local.php on the server.']);
  exit;
}

$dsn = "mysql:host=$host;port=$port;dbname=$db;charset=$charset";
$options = [
  PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
  PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
  PDO::ATTR_EMULATE_PREPARES => false,
];

try {
  $pdo = new PDO($dsn, $user, $pass, $options);
} catch (PDOException $e) {
  error_log('ChurchDB database connection failed: ' . $e->getMessage());
  http_response_code(500);
  echo json_encode(['error' => 'Database connection failed. Check the server database configuration.']);
  exit;
}
