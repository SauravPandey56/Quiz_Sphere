// Describes a MongoDB connection string WITHOUT credentials, so maintenance
// scripts can show which database they are about to touch.
export const describeMongoTarget = (uri) => {
  if (typeof uri !== 'string' || !uri) return '(no connection string)';
  const match = uri.match(/^(mongodb(?:\+srv)?:\/\/)(?:[^@/]*@)?([^/?]+)(\/[^?]*)?/);
  if (!match) return '(unrecognised connection string)';
  const [, scheme, hosts, dbPath] = match;
  const db = dbPath && dbPath.length > 1 ? dbPath.slice(1) : '(default database)';
  return `${scheme}${hosts} → ${db}`;
};

export const isLocalMongoTarget = (uri) => {
  const match = typeof uri === 'string' && uri.match(/^mongodb:\/\/(?:[^@/]*@)?([^/?]+)/);
  if (!match) return false;
  return match[1].split(',').every((host) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host));
};
