export interface PasswordOptions {
  length: number
  uppercase: boolean
  lowercase: boolean
  numbers: boolean
  symbols: boolean
}

const CHARACTER_SETS = {
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  numbers: '0123456789',
  symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?'
} as const

/**
 * Random password using only the selected character types, with at least one character of each.
 * Returns '' when no type is selected.
 */
export function createPassword(options: PasswordOptions): string {
  const sets = (Object.keys(CHARACTER_SETS) as Array<keyof typeof CHARACTER_SETS>)
    .filter((type) => options[type])
    .map((type) => CHARACTER_SETS[type] as string)
  if (sets.length === 0) return ''

  const charset = sets.join('')
  const length = Math.max(options.length, sets.length)
  // Cryptographically secure selection; rejection sampling avoids modulo bias
  const limit = 256 - (256 % charset.length)
  const byte = new Uint8Array(1)
  for (;;) {
    let password = ''
    while (password.length < length) {
      crypto.getRandomValues(byte)
      if (byte[0] < limit) password += charset[byte[0] % charset.length]
    }
    // Redraw the whole password when a type is missing, so every valid password stays equally likely.
    if (sets.every((set) => [...password].some((char) => set.includes(char)))) return password
  }
}
