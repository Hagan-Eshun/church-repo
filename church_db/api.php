<?php
require __DIR__ . '/config.php';
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

function body() { $raw = file_get_contents('php://input'); return $raw ? json_decode($raw, true) : []; }
function send($code, $val){ http_response_code($code); echo json_encode($val); exit; }
function token(){ $h = $_SERVER['HTTP_AUTHORIZATION'] ?? ''; if (preg_match('/Bearer\s+(.+)/i', $h, $m)) return $m[1]; return null; }
function userFor($pdo){ $t = token(); if(!$t) return null; $st = $pdo->prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?'); $st->execute([$t]); return $st->fetch(); }

$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'];

// login
if ($method === 'POST' && $uri === '/api/login') {
  $b = body();
  $email = strtolower(trim($b['email'] ?? ''));
  $pass = $b['password'] ?? '';
  $st = $pdo->prepare('SELECT * FROM users WHERE email=? AND password=?');
  $st->execute([$email, $pass]);
  $u = $st->fetch();
  if (!$u) send(401, ['error'=>'Invalid email or password.']);
  $t = bin2hex(random_bytes(32));
  $pdo->prepare('INSERT INTO sessions(token,user_id) VALUES(?,?)')->execute([$t, $u['id']]);
  send(200, ['token'=>$t, 'user'=>['id'=>$u['id'],'email'=>$u['email'],'role'=>$u['role'],'memberId'=>$u['memberId']]]);
}
// register
if ($method === 'POST' && $uri === '/api/register') {
  $b = body();
  $email = strtolower(trim($b['email'] ?? ''));
  if (!$b['name'] || !$email || !$b['password'] || !$b['phone'] || !is_numeric($b['pledge'])) send(400, ['error'=>'Complete all fields.']);
  $st = $pdo->prepare('SELECT id FROM users WHERE email=?'); $st->execute([$email]);
  if ($st->fetch()) send(409, ['error'=>'That email is already registered.']);
  $pdo->prepare('INSERT INTO members(name,email,phone,joinDate,status,pledge) VALUES(?,?,?,?,?,?)')->execute([$b['name'],$email,$b['phone'],date('Y-m-d'),'active',$b['pledge']]);
  $mid = $pdo->lastInsertId();
  $pdo->prepare('INSERT INTO users(email,password,role,memberId) VALUES(?,?,?,?)')->execute([$email,$b['password'],'member',$mid]);
  $uid = $pdo->lastInsertId();
  $t = bin2hex(random_bytes(32));
  $pdo->prepare('INSERT INTO sessions(token,user_id) VALUES(?,?)')->execute([$t,$uid]);
  send(201, ['token'=>$t, 'user'=>['id'=>$uid,'email'=>$email,'role'=>'member','memberId'=>$mid]]);
}
$user = userFor($pdo);
if (!$user) send(401, ['error'=>'Please sign in again.']);
// logout
if ($method === 'POST' && $uri === '/api/logout') {
  $pdo->prepare('DELETE FROM sessions WHERE token=?')->execute([token()]); send(200, ['ok'=>true]);
}
// member
if ($method === 'GET' && $uri === '/api/member') {
  if ($user['role'] !== 'member') send(403, ['error'=>'Forbidden']);
  $st = $pdo->prepare('SELECT * FROM members WHERE id=?'); $st->execute([$user['memberId']]); $m = $st->fetch();
  if (!$m) send(404, ['error'=>'Member not found']);
  $st = $pdo->prepare('SELECT * FROM contributions WHERE memberId=?'); $st->execute([$m['id']]); $c = $st->fetchAll();
  send(200, ['member'=>$m, 'contributions'=>$c]);
}
if ($user['role'] !== 'admin') send(403, ['error'=>'Forbidden']);
// admin
if ($method === 'GET' && $uri === '/api/admin') {
  $members = $pdo->query('SELECT * FROM members')->fetchAll();
  $contribs = $pdo->query('SELECT * FROM contributions')->fetchAll();
  $users = $pdo->query('SELECT id,email,role,memberId FROM users')->fetchAll();
  send(200, ['members'=>$members,'contributions'=>$contribs,'users'=>$users]);
}
// add member
if ($method === 'POST' && $uri === '/api/members') {
  $b = body();
  $email = strtolower(trim($b['email'] ?? ''));
  $st = $pdo->prepare('SELECT id FROM users WHERE email=?'); $st->execute([$email]);
  if ($st->fetch()) send(409, ['error'=>'That email is already registered.']);
  if (!$b['name'] || !$email || !$b['password'] || !$b['phone'] || !is_numeric($b['pledge'])) send(400, ['error'=>'Complete all member fields.']);
  $pdo->prepare('INSERT INTO members(name,email,phone,joinDate,status,pledge) VALUES(?,?,?,?,?,?)')->execute([$b['name'],$email,$b['phone'],date('Y-m-d'),'active',$b['pledge']]);
  $mid = $pdo->lastInsertId();
  $pdo->prepare('INSERT INTO users(email,password,role,memberId) VALUES(?,?,?,?)')->execute([$email,$b['password'],'member',$mid]);
  $st = $pdo->prepare('SELECT * FROM members WHERE id=?'); $st->execute([$mid]); send(201, $st->fetch());
}
// toggle status
if (preg_match('#^/api/members/(\d+)/status$#', $uri, $m) && $method === 'PATCH') {
  $id = (int)$m[1];
  $st = $pdo->prepare('SELECT status FROM members WHERE id=?'); $st->execute([$id]); $row = $st->fetch();
  if (!$row) send(404, ['error'=>'Member not found']);
  $new = $row['status'] === 'active' ? 'inactive' : 'active';
  $pdo->prepare('UPDATE members SET status=? WHERE id=?')->execute([$new,$id]);
  $st = $pdo->prepare('SELECT * FROM members WHERE id=?'); $st->execute([$id]); send(200, $st->fetch());
}
// add contribution
if ($method === 'POST' && $uri === '/api/contributions') {
  $b = body();
  $mid = (int)($b['memberId'] ?? 0); $amt = (float)($b['amount'] ?? 0);
  $st = $pdo->prepare('SELECT id FROM members WHERE id=?'); $st->execute([$mid]);
  if (!$st->fetch() || $amt <= 0 || !$b['date'] || !$b['type'] || !$b['method']) send(400, ['error'=>'Enter a valid member and payment.']);
  $pdo->prepare('INSERT INTO contributions(memberId,amount,type,method,date,enteredBy) VALUES(?,?,?,?,?,?)')->execute([$mid,$amt,$b['type'],$b['method'],$b['date'],$user['email']]);
  $id = $pdo->lastInsertId();
  $st = $pdo->prepare('SELECT * FROM contributions WHERE id=?'); $st->execute([$id]); send(201, $st->fetch());
}
// delete contribution
if (preg_match('#^/api/contributions/(\d+)$#', $uri, $m) && $method === 'DELETE') {
  $id = (int)$m[1];
  $pdo->prepare('DELETE FROM contributions WHERE id=?')->execute([$id]);
  send(200, ['ok'=>true]);
}
send(404, ['error'=>'Not found']);
