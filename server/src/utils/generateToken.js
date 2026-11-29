import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/env.js';

const generateToken = (userId) => {
  return jwt.sign({ id: userId }, getJwtSecret(), {
    expiresIn: '7d',
  });
};

export default generateToken;
