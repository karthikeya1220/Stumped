export function fail(res, status, message, extra = {}) {
  return res.status(status).json({ error: message, ...extra });
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

export function requireFields(body, fields) {
  const missing = fields.filter((field) => body?.[field] === undefined || body?.[field] === null || body?.[field] === '');
  return missing.length ? `Missing required field(s): ${missing.join(', ')}` : null;
}
