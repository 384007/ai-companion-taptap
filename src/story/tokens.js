/**
 * Cheap token estimator (no tokenizer dependency). CJK characters ≈ 1 token each,
 * other characters ≈ 1 token per 4. Errs high so the real request stays under budget.
 */
const CJK = /[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/g;

export function estimateTokens(text) {
  const s = String(text ?? '');
  const cjk = (s.match(CJK) || []).length;
  return Math.ceil(cjk * 1.05 + (s.length - cjk) / 4) + 2;
}

export function messagesTokens(messages) {
  return messages.reduce((n, m) => n + estimateTokens(m.content) + 4, 0);
}
