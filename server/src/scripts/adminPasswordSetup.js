import { Buffer } from 'node:buffer';
import { stdin, stdout } from 'node:process';
import { StringDecoder } from 'node:string_decoder';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { serverConfig } from '../config/env.js';
import User from '../models/User.js';

const usage = 'Usage: npm run admin:setup -- --email admin@example.com';

const parseEmailArgument = (args) => {
  if (args.includes('--help')) return null;
  if (args.length !== 2 || args[0] !== '--email' || typeof args[1] !== 'string') {
    throw new Error(usage);
  }
  const email = args[1].trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Provide a valid Admin email address.');
  }
  return email;
};

const readLine = (prompt, { hidden = false } = {}) => new Promise((resolve, reject) => {
  if (!stdin.isTTY || !stdout.isTTY) {
    reject(new Error('Run this command in an interactive terminal so the password can be entered securely.'));
    return;
  }

  stdout.write(prompt);
  let value = '';
  let finished = false;
  const originalRawMode = stdin.isRaw;
  const decoder = new StringDecoder('utf8');

  const finish = (error) => {
    if (finished) return;
    finished = true;
    stdin.off('data', onData);
    stdin.setRawMode(originalRawMode);
    stdin.pause();
    stdout.write('\n');
    if (error) reject(error);
    else resolve(value);
  };

  const onData = (chunk) => {
    for (const character of decoder.write(chunk)) {
      if (character === '\u0003') {
        finish(new Error('Admin setup cancelled.'));
        return;
      }
      if (character === '\r' || character === '\n') {
        finish();
        return;
      }
      if (character === '\u007f' || character === '\b') {
        const characters = [...value];
        if (characters.length) {
          characters.pop();
          value = characters.join('');
          if (!hidden) stdout.write('\b \b');
        }
        continue;
      }
      if (character >= ' ' && character !== '\u007f') {
        value += character;
        if (!hidden) stdout.write(character);
      }
    }
  };

  stdin.setRawMode(true);
  stdin.resume();
  stdin.on('data', onData);
});

const confirmAction = async (action, email) => {
  const phrase = `${action} ${email}`;
  console.log(`Database target: ${mongoose.connection.host}/${mongoose.connection.name}`);
  console.log(`This will ${action === 'RESET' ? 'change only the password for' : 'create the first Admin account for'} ${email}.`);
  const confirmation = await readLine(`Type "${phrase}" to continue: `);
  if (confirmation !== phrase) throw new Error('Confirmation did not match; no account was changed.');
};

const readNewPassword = async () => {
  const password = await readLine('Choose a new password (12+ characters): ', { hidden: true });
  const confirmation = await readLine('Re-enter the new password: ', { hidden: true });
  const length = [...password].length;
  if (password !== confirmation) throw new Error('Passwords did not match; no account was changed.');
  if (length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Password must be at least 12 characters and no more than 72 UTF-8 bytes; no account was changed.');
  }
  return password;
};

const run = async () => {
  const email = parseEmailArgument(process.argv.slice(2));
  if (email === null) {
    console.log(usage);
    return;
  }
  if (serverConfig.isProduction) {
    throw new Error('This interactive setup is disabled in production.');
  }
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error('Run this command in an interactive terminal so the password can be entered securely.');
  }

  if (!(await connectDB())) throw new Error('MongoDB is unavailable; no account was changed.');

  const existingUser = await User.findOne({ email });
  if (existingUser && existingUser.role !== 'ADMIN') {
    throw new Error('That email belongs to a non-Admin account; no account was changed.');
  }

  const adminCount = await User.countDocuments({ role: 'ADMIN' });
  if (!existingUser && adminCount > 0) {
    throw new Error('An Admin already exists. Specify an existing Admin email to reset its password; no account was changed.');
  }

  const action = existingUser ? 'RESET' : 'CREATE';
  let name = existingUser?.name;
  if (!existingUser) {
    name = (await readLine('Name for the first Admin account: ')).trim();
    if (!name || name.length > 100) throw new Error('Admin name must be between 1 and 100 characters; no account was changed.');
  }

  await confirmAction(action, email);
  const password = await readNewPassword();

  if (existingUser) {
    const user = await User.findById(existingUser._id);
    if (!user || user.role !== 'ADMIN') {
      throw new Error('The target Admin account changed during setup; no account was changed.');
    }
    user.password = password;
    await user.save();
    console.log('Admin password updated. Account role, status, and profile were preserved.');
    return;
  }

  if (await User.exists({ email }) || await User.exists({ role: 'ADMIN' })) {
    throw new Error('An account was created while setup was in progress; no new account was created.');
  }
  await User.create({
    name,
    email,
    password,
    role: 'ADMIN',
    isVerified: true,
    status: 'ACTIVE',
  });
  console.log('First Admin account created.');
};

try {
  await run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
