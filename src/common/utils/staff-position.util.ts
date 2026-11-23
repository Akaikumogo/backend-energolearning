/** NES / Energo ID lavozim (`post`) — APPROVER / ACCOUNTING tayinlash qoidalari. */

const normalizePost = (value: string) =>
  value
    .toLowerCase()
    .replace(/[\u0060\u02bb\u02bc\u2018\u2019\u201b']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const isDeputyPost = (p: string) =>
  /o'rinbosar|orinbosar|замест|зам\.?\s*|и\.?\s*о\.?\s*зам|deputy|substitute|vice[- ]?/.test(
    p,
  );

/** Filial bosh muhandisi / главный инженер — APPROVER. */
export function isChiefEngineerPost(post?: string | null): boolean {
  const p = normalizePost(post ?? '');
  if (!p || isDeputyPost(p)) return false;
  return /bosh\s*muhandis|bosh\s*injiner|bosh\s*injener|гл\.?\s*инженер|главн[а-яё.]*\s*инженер|gl\.?\s*inzhener|glavn[a-z.]*\s*inzhener|glavn[a-z.]*\s*injener|chief\s*engineer/.test(
    p,
  );
}

/** Filial bosh buxgalteri / bosh hisobchisi — ACCOUNTING. */
export function isChiefAccountantPost(post?: string | null): boolean {
  const p = normalizePost(post ?? '');
  if (!p || isDeputyPost(p)) return false;
  return /bosh\s*buxgalter|bosh\s*hisobchi|bosh\s*hisobchisi|гл\.?\s*бухгалтер|главн[а-яё.]*\s*бухгалтер|главбух|gl\.?\s*buhgalter|glavbuh|chief\s*accountant/.test(
    p,
  );
}
