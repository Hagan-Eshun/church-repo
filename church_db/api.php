<?php
require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
  http_response_code(204);
  exit;
}

function body() {
  $raw = file_get_contents('php://input');
  return $raw ? json_decode($raw, true) : [];
}

function send($code, $val) {
  http_response_code($code);
  echo json_encode($val);
  exit;
}

function token() {
  $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
  if (!$header && function_exists('apache_request_headers')) {
    $headers = apache_request_headers();
    $header = $headers['Authorization'] ?? $headers['authorization'] ?? '';
  }
  if (!$header && isset($_SERVER['PHP_AUTH_DIGEST'])) {
    $header = $_SERVER['PHP_AUTH_DIGEST'];
  }
  if (preg_match('/Bearer\s+(.+)/i', $header, $m)) {
    return trim($m[1]);
  }
  return null;
}

function userFor($pdo) {
  $t = token();
  if (!$t) return null;
  $st = $pdo->prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?');
  $st->execute([$t]);
  return $st->fetch();
}

function audit($pdo, $by, $action, $detail) {
  try {
    $st = $pdo->prepare('INSERT INTO audit(action, detail, `by`) VALUES(?,?,?)');
    $st->execute([$action, $detail, $by]);
  } catch (Exception $e) {
    // If audit table is not yet created, do not fail the request
  }
}

// Extract normalized route starting with /api/ (handles subdirectories, e.g. /church_db/api/...)
$rawUri = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
if (preg_match('#(?:^|/)(?:api|api\.php)(/.*)?$#i', $rawUri, $matches)) {
  $route = '/api' . ($matches[1] ?? '');
} else {
  $route = $rawUri;
}
$method = $_SERVER['REQUEST_METHOD'];

// Public reading endpoint. Changes are restricted to administrators below.
if ($method === 'GET' && $route === '/api/scripture') {
  $posts = $pdo->query(
    'SELECT id, title, reference, explanation, image_data, image_type, created_at, updated_at
     FROM scripture_posts ORDER BY created_at DESC, id DESC'
  )->fetchAll();
  foreach ($posts as &$post) {
    $post['id'] = (int)$post['id'];
    $post['image'] = $post['image_data'] !== null
      ? 'data:' . $post['image_type'] . ';base64,' . $post['image_data']
      : null;
    unset($post['image_data'], $post['image_type']);
  }
  unset($post);
  send(200, $posts);
}

if ($method === 'GET' && $route === '/api/announcements') {
  $announcements = $pdo->query(
    'SELECT id, week_of, title, content, image_data, image_type, created_at, updated_at
     FROM weekly_announcements ORDER BY week_of DESC, id DESC'
  )->fetchAll();
  foreach ($announcements as &$announcement) {
    $announcement['id'] = (int)$announcement['id'];
    $announcement['image'] = $announcement['image_data'] !== null
      ? 'data:' . $announcement['image_type'] . ';base64,' . $announcement['image_data']
      : null;
    unset($announcement['image_data'], $announcement['image_type']);
  }
  unset($announcement);
  send(200, $announcements);
}

if ($method === 'GET' && $route === '/api/events') {
  $events = $pdo->query(
    'SELECT id, event_date, title, description, video_url, image_data, image_type, created_at, updated_at
     FROM events ORDER BY event_date ASC, id ASC'
  )->fetchAll();
  foreach ($events as &$event) {
    $event['id'] = (int)$event['id'];
    $event['image'] = $event['image_data'] !== null
      ? 'data:' . $event['image_type'] . ';base64,' . $event['image_data']
      : null;
    $event['video_embed_url'] = eventVideoEmbed($event['video_url']);
    unset($event['image_data'], $event['image_type']);
  }
  unset($event);
  send(200, $events);
}

if ($method === 'GET' && $route === '/api/gallery') {
  $photos = $pdo->query(
    'SELECT id, title, caption, image_data, image_type, created_at, updated_at
     FROM gallery_photos ORDER BY created_at DESC, id DESC'
  )->fetchAll();
  foreach ($photos as &$photo) {
    $photo['id'] = (int)$photo['id'];
    $photo['image'] = 'data:' . $photo['image_type'] . ';base64,' . $photo['image_data'];
    unset($photo['image_data'], $photo['image_type']);
  }
  unset($photo);
  send(200, $photos);
}

// POST /api/login
if ($method === 'POST' && $route === '/api/login') {
  $b = body();
  $identifier = trim($b['email'] ?? '');
  $pass = (string)($b['password'] ?? '');
  if (strcasecmp($identifier, $adminUsername) === 0) {
    if ($adminPassword === false || $adminPassword === '') {
      send(503, ['error' => 'Administrator sign-in is not configured on the server.']);
    }
    if (!hash_equals($adminPassword, $pass)) {
      send(401, ['error' => 'Invalid username or password.']);
    }
    $st = $pdo->prepare('SELECT * FROM users WHERE role=? ORDER BY id ASC LIMIT 1');
    $st->execute(['admin']);
    $u = $st->fetch();
    if (!$u) send(503, ['error' => 'No administrator account is configured in the database.']);
  } else {
    $email = strtolower($identifier);
    $st = $pdo->prepare('SELECT * FROM users WHERE email=? AND password=? AND role=?');
    $st->execute([$email, $pass, 'member']);
    $u = $st->fetch();
    if (!$u) send(401, ['error' => 'Invalid email or password.']);
  }
  $t = bin2hex(random_bytes(32));
  $pdo->prepare('INSERT INTO sessions(token, user_id) VALUES(?,?)')->execute([$t, $u['id']]);
  send(200, [
    'token' => $t,
    'user' => [
      'id' => (int)$u['id'],
      'email' => $u['role'] === 'admin' ? $adminUsername : $u['email'],
      'role' => $u['role'],
      'memberId' => $u['memberId'] !== null ? (int)$u['memberId'] : null
    ]
  ]);
}

// POST /api/register
if ($method === 'POST' && $route === '/api/register') {
  $b = body();
  $email = strtolower(trim($b['email'] ?? ''));
  $name = trim($b['name'] ?? '');
  $phone = trim($b['phone'] ?? '');
  $pass = (string)($b['password'] ?? '');
  $pledge = isset($b['pledge']) && is_numeric($b['pledge']) ? (float)$b['pledge'] : 0;
  if (!$name || !$email || !$pass || !$phone) send(400, ['error' => 'Complete all fields.']);
  $st = $pdo->prepare('SELECT id FROM users WHERE email=?');
  $st->execute([$email]);
  if ($st->fetch()) send(409, ['error' => 'That email is already registered.']);
  $pdo->prepare('INSERT INTO members(name, email, phone, joinDate, status, pledge) VALUES(?,?,?,?,?,?)')
      ->execute([$name, $email, $phone, date('Y-m-d'), 'active', $pledge]);
  $mid = (int)$pdo->lastInsertId();
  $pdo->prepare('INSERT INTO users(email, password, role, memberId) VALUES(?,?,?,?)')
      ->execute([$email, $pass, 'member', $mid]);
  $uid = (int)$pdo->lastInsertId();
  $t = bin2hex(random_bytes(32));
  $pdo->prepare('INSERT INTO sessions(token, user_id) VALUES(?,?)')->execute([$t, $uid]);
  audit($pdo, $email, 'REGISTER', "$name <$email>");
  send(201, [
    'token' => $t,
    'user' => [
      'id' => $uid,
      'email' => $email,
      'role' => 'member',
      'memberId' => $mid
    ]
  ]);
}

// All subsequent routes require authentication
$user = userFor($pdo);
if (!$user) send(401, ['error' => 'Please sign in again.']);

// POST /api/logout
if ($method === 'POST' && $route === '/api/logout') {
  $pdo->prepare('DELETE FROM sessions WHERE token=?')->execute([token()]);
  send(200, ['ok' => true]);
}

// GET /api/member
if ($method === 'GET' && $route === '/api/member') {
  if ($user['role'] !== 'member') send(403, ['error' => 'Forbidden']);
  $st = $pdo->prepare('SELECT * FROM members WHERE id=?');
  $st->execute([$user['memberId']]);
  $m = $st->fetch();
  if (!$m) send(404, ['error' => 'Member not found']);
  $st = $pdo->prepare('SELECT * FROM contributions WHERE memberId=? ORDER BY date DESC, id DESC');
  $st->execute([$m['id']]);
  $c = $st->fetchAll();
  send(200, ['member' => $m, 'contributions' => $c]);
}

// All subsequent routes require admin role
if ($user['role'] !== 'admin') send(403, ['error' => 'Forbidden']);

function scriptureImage($dataUrl) {
  if ($dataUrl === null || $dataUrl === '') return [null, null];
  if (!is_string($dataUrl) ||
      !preg_match('#^data:(image/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/]*={0,2})$#', $dataUrl, $matches)) {
    send(400, ['error' => 'Choose a valid JPEG, PNG, GIF, or WebP image.']);
  }
  $image = base64_decode($matches[2], true);
  if ($image === false || strlen($image) > 3 * 1024 * 1024) {
    send(400, ['error' => 'Images must be no larger than 3 MB.']);
  }
  $info = getimagesizefromstring($image);
  if ($info === false || $info['mime'] !== $matches[1]) {
    send(400, ['error' => 'The uploaded file is not a valid image.']);
  }
  return [base64_encode($image), $matches[1]];
}

function scriptureLength($value) {
  $length = preg_match_all('/./us', $value, $matches);
  return $length === false ? PHP_INT_MAX : $length;
}

function scriptureFields($b) {
  if (!is_array($b)) send(400, ['error' => 'Invalid request body.']);
  if (!is_string($b['title'] ?? null) ||
      !is_string($b['reference'] ?? null) ||
      !is_string($b['explanation'] ?? null)) {
    send(400, ['error' => 'Enter a title, biblical reference, and explanation.']);
  }
  $title = trim($b['title']);
  $reference = trim($b['reference']);
  $explanation = trim($b['explanation']);
  if ($title === '' || $reference === '' || $explanation === '') {
    send(400, ['error' => 'Enter a title, biblical reference, and explanation.']);
  }
  if (scriptureLength($title) > 200 || scriptureLength($reference) > 200 || scriptureLength($explanation) > 10000) {
    send(400, ['error' => 'Title and reference must be 200 characters or less; explanation must be 10,000 characters or less.']);
  }
  return [$title, $reference, $explanation];
}

function announcementFields($b) {
  if (!is_array($b) ||
      !is_string($b['week_of'] ?? null) ||
      !is_string($b['title'] ?? null) ||
      !is_string($b['content'] ?? null)) {
    send(400, ['error' => 'Enter a week, title, and announcement.']);
  }
  $weekOf = $b['week_of'];
  $title = trim($b['title']);
  $content = trim($b['content']);
  if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $weekOf) ||
      !checkdate((int)substr($weekOf, 5, 2), (int)substr($weekOf, 8, 2), (int)substr($weekOf, 0, 4))) {
    send(400, ['error' => 'Choose a valid week starting date.']);
  }
  if ($title === '' || $content === '') {
    send(400, ['error' => 'Enter a week, title, and announcement.']);
  }
  if (scriptureLength($title) > 200 || scriptureLength($content) > 10000) {
    send(400, ['error' => 'Title must be 200 characters or less; announcement must be 10,000 characters or less.']);
  }
  return [$weekOf, $title, $content];
}

function eventFields($b) {
  if (!is_array($b) ||
      !is_string($b['event_date'] ?? null) ||
      !is_string($b['title'] ?? null) ||
      !is_string($b['description'] ?? null)) {
    send(400, ['error' => 'Enter an event date, title, and description.']);
  }
  $eventDate = $b['event_date'];
  $title = trim($b['title']);
  $description = trim($b['description']);
  if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $eventDate) ||
      !checkdate((int)substr($eventDate, 5, 2), (int)substr($eventDate, 8, 2), (int)substr($eventDate, 0, 4))) {
    send(400, ['error' => 'Choose a valid event date.']);
  }
  if ($title === '' || $description === '') {
    send(400, ['error' => 'Enter an event date, title, and description.']);
  }
  if (scriptureLength($title) > 200 || scriptureLength($description) > 10000) {
    send(400, ['error' => 'Title must be 200 characters or less; description must be 10,000 characters or less.']);
  }
  $videoUrl = eventVideoUrl($b['video_url'] ?? null);
  return [$eventDate, $title, $description, $videoUrl];
}

function galleryPhotoFields($b) {
  if (!is_array($b) ||
      !is_string($b['title'] ?? null) ||
      !is_string($b['caption'] ?? '')) {
    send(400, ['error' => 'Enter a photo title.']);
  }
  $title = trim($b['title']);
  $caption = trim($b['caption'] ?? '');
  if ($title === '') send(400, ['error' => 'Enter a photo title.']);
  if (scriptureLength($title) > 200 || scriptureLength($caption) > 10000) {
    send(400, ['error' => 'Photo titles must be 200 characters or less and captions must be 10,000 characters or less.']);
  }
  return [$title, $caption];
}

function eventVideoUrl($value) {
  if ($value === null || $value === '') return null;
  if (!is_string($value) || strlen($value) > 500) {
    send(400, ['error' => 'Enter a valid YouTube or Vimeo link no longer than 500 characters.']);
  }
  $parts = parse_url(trim($value));
  if ($parts === false || strtolower($parts['scheme'] ?? '') !== 'https' || empty($parts['host'])) {
    send(400, ['error' => 'Use a secure HTTPS YouTube or Vimeo link.']);
  }
  $host = strtolower($parts['host']);
  $path = trim($parts['path'] ?? '', '/');
  $videoId = '';
  if (in_array($host, ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be'], true)) {
    if ($host === 'youtu.be' || $host === 'www.youtu.be') {
      $videoId = explode('/', $path)[0];
    } elseif (strtolower($parts['path'] ?? '') === '/watch') {
      parse_str($parts['query'] ?? '', $query);
      $videoId = is_string($query['v'] ?? null) ? $query['v'] : '';
    } elseif (preg_match('#^(?:embed|shorts|live)/([A-Za-z0-9_-]{11})$#', $path, $matches)) {
      $videoId = $matches[1];
    }
    if (preg_match('/^[A-Za-z0-9_-]{11}$/', $videoId)) {
      return 'https://www.youtube.com/watch?v=' . $videoId;
    }
  } elseif (in_array($host, ['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'], true)) {
    if (preg_match('#(?:^|/)(\d{1,20})$#', $path, $matches)) {
      $videoId = $matches[1];
      $query = [];
      parse_str($parts['query'] ?? '', $query);
      $hash = is_string($query['h'] ?? null) && preg_match('/^[A-Za-z0-9]{1,64}$/', $query['h'])
        ? '&h=' . $query['h']
        : '';
      return 'https://vimeo.com/' . $videoId . ($hash ? '?h=' . substr($hash, 3) : '');
    }
  }
  send(400, ['error' => 'Enter a valid YouTube or Vimeo video link.']);
}

function eventVideoEmbed($value) {
  if (!is_string($value)) return null;
  $parts = parse_url($value);
  if ($parts === false || strtolower($parts['scheme'] ?? '') !== 'https' || empty($parts['host'])) return null;
  $host = strtolower($parts['host']);
  $path = trim($parts['path'] ?? '', '/');
  if (in_array($host, ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be'], true)) {
    $videoId = '';
    if ($host === 'youtu.be' || $host === 'www.youtu.be') {
      $videoId = explode('/', $path)[0];
    } elseif (strtolower($parts['path'] ?? '') === '/watch') {
      parse_str($parts['query'] ?? '', $query);
      $videoId = is_string($query['v'] ?? null) ? $query['v'] : '';
    } elseif (preg_match('#^(?:embed|shorts|live)/([A-Za-z0-9_-]{11})$#', $path, $matches)) {
      $videoId = $matches[1];
    }
    return preg_match('/^[A-Za-z0-9_-]{11}$/', $videoId)
      ? 'https://www.youtube-nocookie.com/embed/' . $videoId
      : null;
  }
  if (in_array($host, ['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'], true) &&
      preg_match('#(?:^|/)(\d{1,20})$#', $path, $matches)) {
    $embedUrl = 'https://player.vimeo.com/video/' . $matches[1];
    $query = [];
    parse_str($parts['query'] ?? '', $query);
    if (is_string($query['h'] ?? null) && preg_match('/^[A-Za-z0-9]{1,64}$/', $query['h'])) {
      $embedUrl .= '?h=' . $query['h'];
    }
    return $embedUrl;
  }
  return null;
}

if ($method === 'POST' && $route === '/api/events') {
  $b = body();
  [$eventDate, $title, $description, $videoUrl] = eventFields($b);
  [$imageData, $imageType] = scriptureImage($b['image'] ?? null);
  $pdo->prepare(
    'INSERT INTO events(event_date, title, description, video_url, image_data, image_type) VALUES(?,?,?,?,?,?)'
  )->execute([$eventDate, $title, $description, $videoUrl, $imageData, $imageType]);
  audit($pdo, $user['email'], 'ADD_EVENT', $title);
  send(201, ['id' => (int)$pdo->lastInsertId()]);
}

if (preg_match('#^/api/events/(\d+)$#', $route, $m) && $method === 'PATCH') {
  $id = (int)$m[1];
  $st = $pdo->prepare('SELECT id, video_url, image_data, image_type FROM events WHERE id=?');
  $st->execute([$id]);
  $existing = $st->fetch();
  if (!$existing) send(404, ['error' => 'Event not found.']);
  $b = body();
  [$eventDate, $title, $description, $videoUrl] = eventFields($b);
  if (array_key_exists('image', $b)) {
    [$imageData, $imageType] = scriptureImage($b['image']);
  } else {
    $imageData = $existing['image_data'];
    $imageType = $existing['image_type'];
  }
  if (!array_key_exists('video_url', $b)) $videoUrl = $existing['video_url'];
  $pdo->prepare(
    'UPDATE events SET event_date=?, title=?, description=?, video_url=?, image_data=?, image_type=? WHERE id=?'
  )->execute([$eventDate, $title, $description, $videoUrl, $imageData, $imageType, $id]);
  audit($pdo, $user['email'], 'EDIT_EVENT', $title);
  send(200, ['ok' => true]);
}

if (preg_match('#^/api/events/(\d+)$#', $route, $m) && $method === 'DELETE') {
  $id = (int)$m[1];
  $st = $pdo->prepare('SELECT title FROM events WHERE id=?');
  $st->execute([$id]);
  $event = $st->fetch();
  if (!$event) send(404, ['error' => 'Event not found.']);
  $pdo->prepare('DELETE FROM events WHERE id=?')->execute([$id]);
  audit($pdo, $user['email'], 'DELETE_EVENT', $event['title']);
  send(200, ['ok' => true]);
}

if ($method === 'POST' && $route === '/api/gallery') {
  $b = body();
  [$title, $caption] = galleryPhotoFields($b);
  [$imageData, $imageType] = scriptureImage($b['image'] ?? null);
  if ($imageData === null) send(400, ['error' => 'Choose a photo to publish.']);
  $pdo->prepare(
    'INSERT INTO gallery_photos(title, caption, image_data, image_type) VALUES(?,?,?,?)'
  )->execute([$title, $caption, $imageData, $imageType]);
  audit($pdo, $user['email'], 'ADD_GALLERY_PHOTO', $title);
  send(201, ['id' => (int)$pdo->lastInsertId()]);
}

if (preg_match('#^/api/gallery/(\d+)$#', $route, $m) && $method === 'PATCH') {
  $id = (int)$m[1];
  $st = $pdo->prepare('SELECT id, image_data, image_type FROM gallery_photos WHERE id=?');
  $st->execute([$id]);
  $existing = $st->fetch();
  if (!$existing) send(404, ['error' => 'Gallery photo not found.']);
  $b = body();
  [$title, $caption] = galleryPhotoFields($b);
  if (array_key_exists('image', $b)) {
    [$imageData, $imageType] = scriptureImage($b['image']);
    if ($imageData === null) send(400, ['error' => 'Choose a photo to publish.']);
  } else {
    $imageData = $existing['image_data'];
    $imageType = $existing['image_type'];
  }
  $pdo->prepare(
    'UPDATE gallery_photos SET title=?, caption=?, image_data=?, image_type=? WHERE id=?'
  )->execute([$title, $caption, $imageData, $imageType, $id]);
  audit($pdo, $user['email'], 'EDIT_GALLERY_PHOTO', $title);
  send(200, ['ok' => true]);
}

if (preg_match('#^/api/gallery/(\d+)$#', $route, $m) && $method === 'DELETE') {
  $id = (int)$m[1];
  $st = $pdo->prepare('SELECT title FROM gallery_photos WHERE id=?');
  $st->execute([$id]);
  $photo = $st->fetch();
  if (!$photo) send(404, ['error' => 'Gallery photo not found.']);
  $pdo->prepare('DELETE FROM gallery_photos WHERE id=?')->execute([$id]);
  audit($pdo, $user['email'], 'DELETE_GALLERY_PHOTO', $photo['title']);
  send(200, ['ok' => true]);
}

if ($method === 'POST' && $route === '/api/announcements') {
  $b = body();
  [$weekOf, $title, $content] = announcementFields($b);
  [$imageData, $imageType] = scriptureImage($b['image'] ?? null);
  $pdo->prepare(
    'INSERT INTO weekly_announcements(week_of, title, content, image_data, image_type) VALUES(?,?,?,?,?)'
  )->execute([$weekOf, $title, $content, $imageData, $imageType]);
  audit($pdo, $user['email'], 'ADD_WEEKLY_ANNOUNCEMENT', $title);
  send(201, ['id' => (int)$pdo->lastInsertId()]);
}

if (preg_match('#^/api/announcements/(\d+)$#', $route, $m) && $method === 'PATCH') {
  $id = (int)$m[1];
  $st = $pdo->prepare('SELECT id, image_data, image_type FROM weekly_announcements WHERE id=?');
  $st->execute([$id]);
  $existing = $st->fetch();
  if (!$existing) send(404, ['error' => 'Announcement not found.']);
  $b = body();
  [$weekOf, $title, $content] = announcementFields($b);
  if (array_key_exists('image', $b)) {
    [$imageData, $imageType] = scriptureImage($b['image']);
  } else {
    $imageData = $existing['image_data'];
    $imageType = $existing['image_type'];
  }
  $pdo->prepare(
    'UPDATE weekly_announcements SET week_of=?, title=?, content=?, image_data=?, image_type=? WHERE id=?'
  )->execute([$weekOf, $title, $content, $imageData, $imageType, $id]);
  audit($pdo, $user['email'], 'EDIT_WEEKLY_ANNOUNCEMENT', $title);
  send(200, ['ok' => true]);
}

if (preg_match('#^/api/announcements/(\d+)$#', $route, $m) && $method === 'DELETE') {
  $id = (int)$m[1];
  $st = $pdo->prepare('SELECT title FROM weekly_announcements WHERE id=?');
  $st->execute([$id]);
  $announcement = $st->fetch();
  if (!$announcement) send(404, ['error' => 'Announcement not found.']);
  $pdo->prepare('DELETE FROM weekly_announcements WHERE id=?')->execute([$id]);
  audit($pdo, $user['email'], 'DELETE_WEEKLY_ANNOUNCEMENT', $announcement['title']);
  send(200, ['ok' => true]);
}

// POST /api/scripture
if ($method === 'POST' && $route === '/api/scripture') {
  $b = body();
  [$title, $reference, $explanation] = scriptureFields($b);
  [$imageData, $imageType] = scriptureImage($b['image'] ?? null);
  $pdo->prepare(
    'INSERT INTO scripture_posts(title, reference, explanation, image_data, image_type) VALUES(?,?,?,?,?)'
  )->execute([$title, $reference, $explanation, $imageData, $imageType]);
  $id = (int)$pdo->lastInsertId();
  audit($pdo, $user['email'], 'ADD_SCRIPTURE_POST', $title);
  send(201, ['id' => $id]);
}

// PATCH /api/scripture/:id
if (preg_match('#^/api/scripture/(\d+)$#', $route, $m) && $method === 'PATCH') {
  $id = (int)$m[1];
  $st = $pdo->prepare('SELECT id, image_data, image_type FROM scripture_posts WHERE id=?');
  $st->execute([$id]);
  $existing = $st->fetch();
  if (!$existing) send(404, ['error' => 'Scripture post not found.']);
  $b = body();
  [$title, $reference, $explanation] = scriptureFields($b);
  if (array_key_exists('image', $b)) {
    [$imageData, $imageType] = scriptureImage($b['image']);
  } else {
    $imageData = $existing['image_data'];
    $imageType = $existing['image_type'];
  }
  $pdo->prepare(
    'UPDATE scripture_posts SET title=?, reference=?, explanation=?, image_data=?, image_type=? WHERE id=?'
  )->execute([$title, $reference, $explanation, $imageData, $imageType, $id]);
  audit($pdo, $user['email'], 'EDIT_SCRIPTURE_POST', $title);
  send(200, ['ok' => true]);
}

// DELETE /api/scripture/:id
if (preg_match('#^/api/scripture/(\d+)$#', $route, $m) && $method === 'DELETE') {
  $id = (int)$m[1];
  $st = $pdo->prepare('SELECT title FROM scripture_posts WHERE id=?');
  $st->execute([$id]);
  $post = $st->fetch();
  if (!$post) send(404, ['error' => 'Scripture post not found.']);
  $pdo->prepare('DELETE FROM scripture_posts WHERE id=?')->execute([$id]);
  audit($pdo, $user['email'], 'DELETE_SCRIPTURE_POST', $post['title']);
  send(200, ['ok' => true]);
}

// GET /api/admin
if ($method === 'GET' && $route === '/api/admin') {
  $members = $pdo->query('SELECT * FROM members ORDER BY id ASC')->fetchAll();
  $contribs = $pdo->query('SELECT * FROM contributions ORDER BY date DESC, id DESC')->fetchAll();
  $users = $pdo->query('SELECT id, email, role, memberId FROM users ORDER BY id ASC')->fetchAll();
  $audit = [];
  try {
    $audit = $pdo->query('SELECT ts, action, detail, `by` FROM audit ORDER BY id DESC LIMIT 50')->fetchAll();
  } catch (Exception $e) {}
  send(200, [
    'members' => $members,
    'contributions' => $contribs,
    'users' => $users,
    'audit' => $audit ?: []
  ]);
}

// POST /api/members
if ($method === 'POST' && $route === '/api/members') {
  $b = body();
  $email = strtolower(trim($b['email'] ?? ''));
  $name = trim($b['name'] ?? '');
  $phone = trim($b['phone'] ?? '');
  $pass = (string)($b['password'] ?? '');
  $pledge = isset($b['pledge']) && is_numeric($b['pledge']) ? (float)$b['pledge'] : 0;
  $st = $pdo->prepare('SELECT id FROM users WHERE email=?');
  $st->execute([$email]);
  if ($st->fetch()) send(409, ['error' => 'That email is already registered.']);
  if (!$name || !$email || !$pass || !$phone) send(400, ['error' => 'Complete all member fields.']);
  $pdo->prepare('INSERT INTO members(name, email, phone, joinDate, status, pledge) VALUES(?,?,?,?,?,?)')
      ->execute([$name, $email, $phone, date('Y-m-d'), 'active', $pledge]);
  $mid = (int)$pdo->lastInsertId();
  $pdo->prepare('INSERT INTO users(email, password, role, memberId) VALUES(?,?,?,?)')
      ->execute([$email, $pass, 'member', $mid]);
  audit($pdo, $user['email'], 'ADD_MEMBER', "$name <$email>");
  $st = $pdo->prepare('SELECT * FROM members WHERE id=?');
  $st->execute([$mid]);
  send(201, $st->fetch());
}

// PATCH /api/members/:id/status
if (preg_match('#^/api/members/(\d+)/status$#', $route, $m) && $method === 'PATCH') {
  $id = (int)$m[1];
  $st = $pdo->prepare('SELECT id, name, status FROM members WHERE id=?');
  $st->execute([$id]);
  $row = $st->fetch();
  if (!$row) send(404, ['error' => 'Member not found']);
  $new = $row['status'] === 'active' ? 'inactive' : 'active';
  $pdo->prepare('UPDATE members SET status=? WHERE id=?')->execute([$new, $id]);
  audit($pdo, $user['email'], 'MEMBER_STATUS', "{$row['name']} -> $new");
  $st = $pdo->prepare('SELECT * FROM members WHERE id=?');
  $st->execute([$id]);
  send(200, $st->fetch());
}

// POST /api/contributions
if ($method === 'POST' && $route === '/api/contributions') {
  $b = body();
  $mid = (int)($b['memberId'] ?? 0);
  $amt = (float)($b['amount'] ?? 0);
  $st = $pdo->prepare('SELECT id, name FROM members WHERE id=?');
  $st->execute([$mid]);
  $mem = $st->fetch();
  if (!$mem || $amt <= 0 || empty($b['date']) || empty($b['type']) || empty($b['method'])) {
    send(400, ['error' => 'Enter a valid member and payment.']);
  }
  $pdo->prepare('INSERT INTO contributions(memberId, amount, type, method, date, enteredBy) VALUES(?,?,?,?,?,?)')
      ->execute([$mid, $amt, (string)$b['type'], (string)$b['method'], (string)$b['date'], $user['email']]);
  $id = (int)$pdo->lastInsertId();
  audit($pdo, $user['email'], 'ADD_PAYMENT', "{$mem['name']} - GHS {$amt} ({$b['type']})");
  $st = $pdo->prepare('SELECT * FROM contributions WHERE id=?');
  $st->execute([$id]);
  send(201, $st->fetch());
}

// DELETE /api/contributions/:id
if (preg_match('#^/api/contributions/(\d+)$#', $route, $m) && $method === 'DELETE') {
  $id = (int)$m[1];
  $pdo->prepare('DELETE FROM contributions WHERE id=?')->execute([$id]);
  audit($pdo, $user['email'], 'DELETE_PAYMENT', "Payment $id deleted");
  send(200, ['ok' => true]);
}

send(404, ['error' => 'Not found']);
