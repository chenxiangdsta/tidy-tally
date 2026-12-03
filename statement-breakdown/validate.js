// Request and answer checks for POST /categorise.
// Phase 1 skeleton: both are empty on purpose lah. Dev A fills checkRequest in A1
// and checkAnswer in A3. Each returns null when fine, or an error code string.

/** @returns {null | "bad_request" | "too_large"} */
export function checkRequest(body) {
  return null;
}

/**
 * Takes the request lines and the model's parsed answer, returns a clean answer
 * that obeys the contract, or an error code. Skeleton: trusts the answer as-is.
 * @returns {{ categories: string[], assignments: {id:number, category:string}[] } | "model_failed"}
 */
export function checkAnswer(lines, answer) {
  return answer;
}
