const redactField = (key, value) => {
  if (/(password|token|secret|authorization|email|phone|address|coordinate|location)/i.test(key)) return '[REDACTED]';
  return value;
};

const write = (level, event, fields = {}) => {
  const safeFields = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, redactField(key, value)]));
  const record = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    event,
    ...safeFields,
  });
  if (level === 'error') console.error(record);
  else if (level === 'warn') console.warn(record);
  else console.log(record);
};

export const logger = Object.freeze({
  info: (event, fields) => write('info', event, fields),
  warn: (event, fields) => write('warn', event, fields),
  error: (event, fields) => write('error', event, fields),
});
