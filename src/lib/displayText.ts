/** Repairs UTF-8 text that was accidentally decoded as a legacy single-byte encoding. */
export function displayText(value: string): string {
  let result = value

  for (let pass = 0; pass < 2 && /[ÃÂ]/.test(result); pass += 1) {
    const codePoints = Array.from(result, character => character.codePointAt(0)!)
    if (codePoints.some(codePoint => codePoint > 0xff)) break

    try {
      const decoded = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(codePoints))
      if (decoded === result) break
      result = decoded
    } catch {
      break
    }
  }

  return result
}
