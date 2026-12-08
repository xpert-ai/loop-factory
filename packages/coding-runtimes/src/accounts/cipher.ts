import { Injectable } from '@nestjs/common'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { z } from 'zod/v3'

const envelope = z.object({ v: z.literal(1), iv: z.string(), tag: z.string(), data: z.string() }).strict()
/** The key is deployment-owned, never a plugin config field or part of the stored account. */
@Injectable()
export class AccountCipher {
  configured() { try { this.key(); return true } catch { return false } }
  seal(plaintext: string, associatedData: string) {
    const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', this.key(), iv)
    cipher.setAAD(Buffer.from(associatedData))
    const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
    return JSON.stringify({ v: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') })
  }
  open(value: string, associatedData: string) {
    const key = this.key()
    try {
      const parsed = envelope.parse(JSON.parse(value)), iv = Buffer.from(parsed.iv, 'base64'), tag = Buffer.from(parsed.tag, 'base64')
      if (iv.length !== 12 || tag.length !== 16 || parsed.data.length > 2_000_000) throw new Error()
      const cipher = createDecipheriv('aes-256-gcm', key, iv)
      cipher.setAAD(Buffer.from(associatedData)); cipher.setAuthTag(tag)
      return Buffer.concat([cipher.update(Buffer.from(parsed.data, 'base64')), cipher.final()]).toString('utf8')
    } catch { throw new Error('coding_account_decryption_failed') }
  }
  private key() {
    const encoded = process.env.LOOPFACTORY_ACCOUNT_ENCRYPTION_KEY
    if (!encoded || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) throw new Error('coding_account_key_unavailable')
    const key = Buffer.from(encoded, 'base64')
    if (key.length !== 32) throw new Error('coding_account_key_unavailable')
    return key
  }
}
