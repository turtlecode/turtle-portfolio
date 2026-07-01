import CryptoJS from 'crypto-js';

/**
 * Derives a cryptographic key from a password and salt using PBKDF2
 */
export function deriveKey(password: string, salt: string): string {
  return CryptoJS.PBKDF2(password, salt, {
    keySize: 256 / 32,
    iterations: 1000,
  }).toString();
}

/**
 * Generates a random hexadecimal string for salts or master keys
 */
export function generateRandomHex(sizeBits: number = 256): string {
  return CryptoJS.lib.WordArray.random(sizeBits / 8).toString();
}

/**
 * Computes the SHA-256 hash of a string
 */
export function hashPassword(password: string): string {
  return CryptoJS.SHA256(password).toString();
}

/**
 * Encrypts a string of plaintext using a specified key (AES-256)
 */
export function encryptData(plaintext: string, keyHex: string): string {
  return CryptoJS.AES.encrypt(plaintext, keyHex).toString();
}

/**
 * Decrypts AES-256 ciphertext using a specified key
 */
export function decryptData(ciphertext: string, keyHex: string): string {
  const bytes = CryptoJS.AES.decrypt(ciphertext, keyHex);
  const decryptedText = bytes.toString(CryptoJS.enc.Utf8);
  if (!decryptedText) {
    throw new Error('Decryption failed. Invalid key or corrupted data.');
  }
  return decryptedText;
}
